"""Storage: PostgreSQL + pgvector when DATABASE_URL is set, otherwise process memory."""
import io
import threading
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import List, Optional

from .text import chunk_words

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
SCHEMA = """
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS knowledge (
    id SERIAL PRIMARY KEY, document_id TEXT UNIQUE NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS knowledge_vector (
    id SERIAL PRIMARY KEY, knowledge_id INT REFERENCES knowledge(id) ON DELETE CASCADE,
    chunk_text TEXT NOT NULL, chunk_vector VECTOR(768) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS knowledge_vector_hnsw ON knowledge_vector USING hnsw (chunk_vector vector_cosine_ops);
CREATE TABLE IF NOT EXISTS chat_history (
    id SERIAL PRIMARY KEY, instruction TEXT NOT NULL, input_data TEXT NOT NULL DEFAULT '', response TEXT NOT NULL,
    input_vector VECTOR(768), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS cached_chat (
    id SERIAL PRIMARY KEY, chat_history_id INT UNIQUE REFERENCES chat_history(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS analytics (
    id SERIAL PRIMARY KEY, type VARCHAR(20) NOT NULL CHECK (type IN ('like', 'dislike', 'regenerate')),
    chat_history_id INT REFERENCES chat_history(id) ON DELETE CASCADE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
"""


class DuplicateDocument(ValueError):
    pass


def pdf_text(content: bytes) -> str:
    from pypdf import PdfReader

    return "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(content)).pages)


def seed_documents() -> List[tuple]:
    """The bundled Emerald knowledge base as (document_id, chunks)."""
    docs = []
    for path in sorted(DATA_DIR.iterdir()):
        if path.suffix == ".txt":
            docs.append((path.stem, chunk_words(path.read_text(encoding="utf-8"))))
        elif path.suffix == ".pdf":
            docs.append((path.stem, chunk_words(pdf_text(path.read_bytes()))))
    return docs


def _vec(v: Optional[List[float]]) -> Optional[str]:
    return None if v is None else "[" + ",".join(f"{x:.6f}" for x in v) + "]"


class MemoryStore:
    persistent = False

    def __init__(self):
        self.lock = threading.RLock()
        self.chunks = []  # {document_id, chunk_text, vector}
        self.chats = {}
        self.cache = {}  # question -> chat id
        self.reactions = []
        for doc_id, chunks in seed_documents():
            self.chunks += [{"document_id": doc_id, "chunk_text": c, "vector": None} for c in chunks]

    def documents(self):
        counts = {}
        for c in self.chunks:
            counts[c["document_id"]] = counts.get(c["document_id"], 0) + 1
        return [{"document_id": d, "chunks": n} for d, n in counts.items()]

    def all_chunks(self):
        return [{"document_id": c["document_id"], "chunk_text": c["chunk_text"]} for c in self.chunks]

    def add_document(self, doc_id, chunks, vectors):
        with self.lock:
            if any(c["document_id"] == doc_id for c in self.chunks):
                raise DuplicateDocument(doc_id)
            vectors = vectors or [None] * len(chunks)
            self.chunks += [{"document_id": doc_id, "chunk_text": c, "vector": v} for c, v in zip(chunks, vectors)]

    def search(self, query_vec, k, embed_docs):
        """Cosine search. Bundled chunks are embedded on first use."""
        with self.lock:
            missing = [c for c in self.chunks if c["vector"] is None]
            if missing:
                for c, v in zip(missing, embed_docs([c["chunk_text"] for c in missing])):
                    c["vector"] = v
            ranked = sorted(
                ({"document_id": c["document_id"], "chunk_text": c["chunk_text"],
                  "similarity": sum(a * b for a, b in zip(query_vec, c["vector"]))} for c in self.chunks),
                key=lambda r: r["similarity"], reverse=True)
        return ranked[:k]

    def cache_get(self, question):
        chat = self.chats.get(self.cache.get(question))
        return chat and {"id": chat["id"], "response": chat["response"]}

    def save_chat(self, question, response, vector):
        with self.lock:
            chat_id = len(self.chats) + 1
            self.chats[chat_id] = {"id": chat_id, "instruction": question, "response": response}
        return chat_id

    def get_chat(self, chat_id):
        return self.chats.get(chat_id)

    def cache_put(self, chat_id):
        self.cache[self.chats[chat_id]["instruction"]] = chat_id

    def cache_delete(self, chat_id):
        with self.lock:
            self.cache = {q: i for q, i in self.cache.items() if i != chat_id}

    def add_reaction(self, chat_id, reaction):
        self.reactions.append((reaction, datetime.now(timezone.utc)))

    def stats(self, days):
        since = datetime.now(timezone.utc) - timedelta(days=days - 1)
        rows = {}
        for kind, at in self.reactions:
            if at.date() >= since.date():
                rows[(at.date().isoformat(), kind)] = rows.get((at.date().isoformat(), kind), 0) + 1
        return {"rows": [{"day": d, "type": t, "count": n} for (d, t), n in rows.items()],
                "chats": len(self.chats), "cached": len(self.cache)}


class PgStore:
    persistent = True

    def __init__(self, url: str):
        self.url = url

    @contextmanager
    def cursor(self):
        import psycopg2
        from psycopg2.extras import RealDictCursor

        conn = psycopg2.connect(self.url, connect_timeout=8)
        try:
            with conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
                yield cur
        finally:
            conn.close()

    def init_schema(self):
        with self.cursor() as cur:
            cur.execute(SCHEMA)

    def documents(self):
        with self.cursor() as cur:
            cur.execute("""SELECT k.document_id, COUNT(v.id)::int AS chunks FROM knowledge k
                           LEFT JOIN knowledge_vector v ON v.knowledge_id = k.id
                           GROUP BY k.id ORDER BY k.id""")
            return [dict(r) for r in cur.fetchall()]

    def all_chunks(self):
        with self.cursor() as cur:
            cur.execute("""SELECT k.document_id, v.chunk_text FROM knowledge_vector v
                           JOIN knowledge k ON k.id = v.knowledge_id ORDER BY v.id""")
            return [dict(r) for r in cur.fetchall()]

    def add_document(self, doc_id, chunks, vectors):
        with self.cursor() as cur:
            cur.execute("INSERT INTO knowledge (document_id) VALUES (%s) ON CONFLICT DO NOTHING RETURNING id", (doc_id,))
            row = cur.fetchone()
            if row is None:
                raise DuplicateDocument(doc_id)
            for chunk, vector in zip(chunks, vectors):
                cur.execute("INSERT INTO knowledge_vector (knowledge_id, chunk_text, chunk_vector) "
                            "VALUES (%s, %s, %s::vector)", (row["id"], chunk, _vec(vector)))

    def search(self, query_vec, k, embed_docs=None):
        q = _vec(query_vec)
        with self.cursor() as cur:
            cur.execute("""SELECT k.document_id, v.chunk_text, 1 - (v.chunk_vector <=> %s::vector) AS similarity
                           FROM knowledge_vector v JOIN knowledge k ON k.id = v.knowledge_id
                           ORDER BY v.chunk_vector <=> %s::vector LIMIT %s""", (q, q, k))
            return [dict(r) for r in cur.fetchall()]

    def cache_get(self, question):
        with self.cursor() as cur:
            cur.execute("""SELECT ch.id, ch.response FROM chat_history ch
                           JOIN cached_chat cc ON cc.chat_history_id = ch.id
                           WHERE ch.instruction = %s ORDER BY cc.created_at DESC LIMIT 1""", (question,))
            return cur.fetchone()

    def save_chat(self, question, response, vector):
        with self.cursor() as cur:
            cur.execute("INSERT INTO chat_history (instruction, response, input_vector) "
                        "VALUES (%s, %s, %s::vector) RETURNING id", (question, response, _vec(vector)))
            return cur.fetchone()["id"]

    def get_chat(self, chat_id):
        with self.cursor() as cur:
            cur.execute("SELECT id, instruction, response FROM chat_history WHERE id = %s", (chat_id,))
            return cur.fetchone()

    def cache_put(self, chat_id):
        with self.cursor() as cur:
            cur.execute("INSERT INTO cached_chat (chat_history_id) VALUES (%s) ON CONFLICT DO NOTHING", (chat_id,))

    def cache_delete(self, chat_id):
        with self.cursor() as cur:
            cur.execute("DELETE FROM cached_chat WHERE chat_history_id = %s", (chat_id,))

    def add_reaction(self, chat_id, reaction):
        with self.cursor() as cur:
            cur.execute("INSERT INTO analytics (type, chat_history_id) VALUES (%s, %s)", (reaction, chat_id))

    def stats(self, days):
        with self.cursor() as cur:
            cur.execute("""SELECT to_char(created_at, 'YYYY-MM-DD') AS day, type, COUNT(*)::int AS count
                           FROM analytics WHERE created_at >= CURRENT_DATE - %s::int
                           GROUP BY 1, 2 ORDER BY 1""", (days - 1,))
            rows = [dict(r) for r in cur.fetchall()]
            cur.execute("SELECT (SELECT COUNT(*) FROM chat_history)::int AS chats, "
                        "(SELECT COUNT(*) FROM cached_chat)::int AS cached")
            return {"rows": rows, **cur.fetchone()}
