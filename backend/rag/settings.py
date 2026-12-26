import os
from dataclasses import dataclass


def _env(name: str, default: str = "") -> str:
    return os.getenv(name, default).strip()


@dataclass(frozen=True)
class Settings:
    database_url: str
    gemini_key: str
    jina_key: str
    groq_key: str
    admin_key: str
    groq_model: str
    gemini_llm_model: str
    embed_model: str
    rerank_model: str
    rerank_threshold: float
    rerank_calibrated: bool
    lexical_threshold: float


def load() -> Settings:
    threshold = _env("RERANK_THRESHOLD")
    return Settings(
        database_url=_env("DATABASE_URL") or _env("POSTGRES_URL"),
        gemini_key=_env("GEMINI_API_KEY"),
        jina_key=_env("JINA_API_KEY"),
        groq_key=_env("GROQ_API_KEY"),
        admin_key=_env("ADMIN_API_KEY"),
        groq_model=_env("GROQ_MODEL", "openai/gpt-oss-20b"),
        gemini_llm_model=_env("GEMINI_LLM_MODEL", "gemini-flash-latest"),
        embed_model=_env("GEMINI_EMBED_MODEL", "gemini-embedding-001"),
        rerank_model=_env("JINA_RERANK_MODEL", "jina-reranker-v2-base-multilingual"),
        rerank_threshold=float(threshold or "0.1"),
        rerank_calibrated=bool(threshold),
        lexical_threshold=float(_env("LEXICAL_THRESHOLD", "0.3")),
    )
