import secrets
import time
from collections import defaultdict, deque
from typing import Literal, Optional

from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, Request, UploadFile
from pydantic import BaseModel, Field

from rag import pipeline, providers, settings as config
from rag.store import DuplicateDocument, MemoryStore, PgStore, pdf_text, seed_documents
from rag.text import chunk_words, normalize

MAX_UPLOAD_BYTES = 4 * 1024 * 1024  # Vercel rejects larger request bodies
RATE_LIMIT = 30  # model-backed requests per minute per client, per instance

app = FastAPI(title="Emerald RAG Service", docs_url="/api/docs", openapi_url="/api/openapi.json")
_store = None
_hits = defaultdict(deque)


def get_settings() -> config.Settings:
    return config.load()


def get_store(s: config.Settings = Depends(get_settings)):
    global _store
    if _store is None:
        _store = PgStore(s.database_url) if s.database_url else MemoryStore()
    return _store


def rate_limit(request: Request):
    forwarded = request.headers.get("x-forwarded-for", "")
    client = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
    now = time.monotonic()
    window = _hits[client]
    while window and now - window[0] > 60:
        window.popleft()
    if len(window) >= RATE_LIMIT:
        raise HTTPException(429, "Too many requests. Wait a minute and try again.")
    window.append(now)


def require_admin(x_api_key: Optional[str] = Header(None), s: config.Settings = Depends(get_settings)):
    if not s.admin_key:
        raise HTTPException(503, "ADMIN_API_KEY is not set on the server.")
    if not x_api_key or not secrets.compare_digest(x_api_key.encode(), s.admin_key.encode()):
        raise HTTPException(401, "Invalid API key.")


class ChatRequest(BaseModel):
    instruction: str = Field(max_length=500)


class ReactionRequest(BaseModel):
    chat_history_id: int
    reaction: Literal["like", "dislike"]


class RegenerateRequest(BaseModel):
    chat_history_id: int
    # Used when a serverless instance without a database no longer remembers the chat.
    instruction: Optional[str] = Field(None, max_length=500)


@app.get("/api/health")
def health(s: config.Settings = Depends(get_settings)):
    return {
        "database": "pgvector" if s.database_url else "memory",
        "retrieval": "vector" if s.gemini_key else "keyword",
        "gate": "rerank" if s.jina_key else "keyword",
        "llm": s.groq_model if s.groq_key else s.gemini_llm_model if s.gemini_key else None,
        "threshold": s.rerank_threshold if s.jina_key else s.lexical_threshold,
        "calibrated": s.rerank_calibrated if s.jina_key else True,
    }


@app.post("/api/chat", dependencies=[Depends(rate_limit)])
def chat(body: ChatRequest, s=Depends(get_settings), store=Depends(get_store)):
    if not normalize(body.instruction):
        raise HTTPException(400, "Write a question first.")
    return pipeline.chat(s, store, body.instruction)


@app.post("/api/regenerate", dependencies=[Depends(rate_limit)])
def regenerate(body: RegenerateRequest, s=Depends(get_settings), store=Depends(get_store)):
    old = store.get_chat(body.chat_history_id)
    if old:
        question = old["instruction"]
        store.add_reaction(old["id"], "regenerate")
    elif not store.persistent and body.instruction:
        question = normalize(body.instruction)
    else:
        raise HTTPException(404, "That chat was not found.")
    return pipeline.regenerate(s, store, body.chat_history_id, question)


@app.post("/api/react", dependencies=[Depends(rate_limit)])
def react(body: ReactionRequest, store=Depends(get_store)):
    if not store.get_chat(body.chat_history_id):
        raise HTTPException(404, "That chat was not found.")
    store.add_reaction(body.chat_history_id, body.reaction)
    if body.reaction == "dislike":
        store.cache_delete(body.chat_history_id)
    return {"saved": True, "persistent": store.persistent}


@app.get("/api/search", dependencies=[Depends(rate_limit)])
def search(q: str = Query(..., max_length=500), s=Depends(get_settings), store=Depends(get_store)):
    trace = {"timings_ms": {}, "notes": []}
    pipeline.retrieve(s, store, normalize(q), trace)
    return trace


@app.get("/api/knowledge")
def knowledge(store=Depends(get_store)):
    return {"documents": store.documents(), "chunks": store.all_chunks()}


@app.get("/api/stats")
def stats(days: int = Query(14, ge=1, le=90), store=Depends(get_store)):
    return {**store.stats(days), "days": days, "persistent": store.persistent}


def _ingest(s, store, doc_id: str, chunks):
    vectors = providers.embed(s, chunks, "doc") if s.gemini_key else None
    if store.persistent and vectors is None:
        raise HTTPException(503, "GEMINI_API_KEY is required to store documents in the database.")
    store.add_document(doc_id, chunks, vectors)


@app.post("/api/add_knowledge", dependencies=[Depends(require_admin)])
def add_knowledge(document_id: str = Query(..., min_length=1, max_length=80), file: UploadFile = File(...),
                  s=Depends(get_settings), store=Depends(get_store)):
    if file.content_type not in ("text/plain", "application/pdf"):
        raise HTTPException(400, "Only PDF and TXT files are supported.")
    content = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "The file is larger than 4 MB.")
    try:
        text = content.decode("utf-8") if file.content_type == "text/plain" else pdf_text(content)
    except Exception:
        raise HTTPException(400, "The file could not be read.")
    chunks = chunk_words(text)
    if not chunks:
        raise HTTPException(400, "No text found. Scanned PDFs need OCR first.")
    if len(chunks) > 300:
        raise HTTPException(413, "The document is too long for one upload (more than 300 chunks).")
    try:
        _ingest(s, store, document_id, chunks)
    except DuplicateDocument:
        raise HTTPException(409, f"document_id '{document_id}' already exists.")
    except providers.ProviderError as e:
        raise HTTPException(502, f"Embedding failed: {e}")
    return {"document_id": document_id, "chunks": len(chunks)}


@app.post("/api/admin/seed", dependencies=[Depends(require_admin)])
def seed(s=Depends(get_settings), store=Depends(get_store)):
    """Create the tables and load the bundled knowledge base. Safe to run twice."""
    if not store.persistent:
        return {"added": [], "detail": "Memory mode already contains the bundled documents."}
    store.init_schema()
    existing = {d["document_id"] for d in store.documents()}
    added = []
    for doc_id, chunks in seed_documents():
        if doc_id not in existing:
            try:
                _ingest(s, store, doc_id, chunks)
            except providers.ProviderError as e:
                raise HTTPException(502, f"Embedding failed: {e}")
            added.append(doc_id)
    return {"added": added}
