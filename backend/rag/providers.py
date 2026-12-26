"""Thin HTTP clients for the hosted models. No SDKs, so the Vercel bundle stays small."""
import math
from typing import List, Tuple

import httpx

from .settings import Settings

EMBED_DIM = 768
GEMINI = "https://generativelanguage.googleapis.com/v1beta"
TIMEOUT = httpx.Timeout(20.0, connect=5.0)


class ProviderError(RuntimeError):
    pass


def _post(url: str, headers: dict, body: dict) -> dict:
    try:
        r = httpx.post(url, headers=headers, json=body, timeout=TIMEOUT)
        r.raise_for_status()
        return r.json()
    except (httpx.HTTPError, ValueError) as e:
        status = getattr(getattr(e, "response", None), "status_code", "")
        raise ProviderError(f"{httpx.URL(url).host} {status or type(e).__name__}") from e


def _unit(vec: List[float]) -> List[float]:
    vec = vec[:EMBED_DIM]
    if len(vec) != EMBED_DIM:
        raise ProviderError("embedding has the wrong dimension")
    norm = math.sqrt(sum(x * x for x in vec)) or 1.0
    return [x / norm for x in vec]


def embed(s: Settings, texts: List[str], kind: str) -> List[List[float]]:
    task = {"doc": "RETRIEVAL_DOCUMENT", "query": "RETRIEVAL_QUERY"}[kind]
    out: List[List[float]] = []
    for i in range(0, len(texts), 100):
        body = {"requests": [
            {"model": f"models/{s.embed_model}", "content": {"parts": [{"text": t}]},
             "taskType": task, "outputDimensionality": EMBED_DIM}
            for t in texts[i:i + 100]
        ]}
        data = _post(f"{GEMINI}/models/{s.embed_model}:batchEmbedContents", {"x-goog-api-key": s.gemini_key}, body)
        out.extend(_unit(e["values"]) for e in data.get("embeddings", []))
    if len(out) != len(texts):
        raise ProviderError("embedding count mismatch")
    return out


def rerank(s: Settings, question: str, documents: List[str]) -> List[float]:
    """Relevance score (0 to 1) per document, in the order given."""
    data = _post(
        "https://api.jina.ai/v1/rerank",
        {"Authorization": f"Bearer {s.jina_key}"},
        {"model": s.rerank_model, "query": question, "documents": documents,
         "top_n": len(documents), "return_documents": False},
    )
    scores = [0.0] * len(documents)
    for item in data.get("results", []):
        scores[item["index"]] = float(item["relevance_score"])
    return scores


def generate(s: Settings, system: str, user: str, temperature: float) -> Tuple[str, str, bool]:
    """Return (answer, model, truncated). Groq first, Gemini as backup."""
    errors = []
    if s.groq_key:
        try:
            body = {
                "model": s.groq_model,
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
                "temperature": temperature,
                "max_completion_tokens": 800,
            }
            if "gpt-oss" in s.groq_model:
                body.update(reasoning_effort="low", include_reasoning=False)
            data = _post("https://api.groq.com/openai/v1/chat/completions",
                         {"Authorization": f"Bearer {s.groq_key}"}, body)
            choice = data["choices"][0]
            text = (choice["message"].get("content") or "").strip()
            if text:
                return text, s.groq_model, choice.get("finish_reason") == "length"
            errors.append("groq returned an empty answer")
        except (ProviderError, KeyError, IndexError) as e:
            errors.append(str(e))
    if s.gemini_key:
        try:
            data = _post(
                f"{GEMINI}/models/{s.gemini_llm_model}:generateContent",
                {"x-goog-api-key": s.gemini_key},
                {"systemInstruction": {"parts": [{"text": system}]},
                 "contents": [{"role": "user", "parts": [{"text": user}]}],
                 "generationConfig": {"temperature": temperature}},
            )
            cand = data["candidates"][0]
            text = "".join(p.get("text", "") for p in cand["content"]["parts"] if not p.get("thought")).strip()
            if text:
                return text, s.gemini_llm_model, cand.get("finishReason") == "MAX_TOKENS"
            errors.append("gemini returned an empty answer")
        except (ProviderError, KeyError, IndexError) as e:
            errors.append(str(e))
    raise ProviderError("; ".join(errors) or "no language model key configured")
