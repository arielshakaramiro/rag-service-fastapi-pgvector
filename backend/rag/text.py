"""Pure text helpers: chunking, answer cleaning and the number grounding guardrail.

Ported from the self-hosted service in ../../local/app.py.
"""
import re
from typing import List

FALLBACK = "Maaf, informasi tersebut belum tersedia. Silakan hubungi customer service Emerald."
CHUNK_WORDS = 60
CHUNK_OVERLAP = 15

NUM_RE = re.compile(r"\d+(?:[.,]\d+)*")
PRICE_RE = re.compile(r"Rp\.?\s*(\d+(?:[.,]\d+)*)", re.IGNORECASE)
SENT_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")
LIST_MARKER_RE = re.compile(r"(?m)^\s*\d{1,2}[.)]\s+")


def normalize(text: str) -> str:
    return " ".join(text.lower().split())


def chunk_words(text: str, size: int = CHUNK_WORDS, overlap: int = CHUNK_OVERLAP) -> List[str]:
    if not (0 <= overlap < size):
        raise ValueError("Butuh 0 <= overlap < size")
    words, chunks = text.split(), []
    for i in range(0, len(words), size - overlap):
        chunks.append(" ".join(words[i:i + size]))
        if i + size >= len(words):
            break
    return chunks


def clean_answer(answer: str, question: str, truncated: bool = False) -> str:
    """Drop an echoed question, repeated sentences and a sentence cut off by the token limit."""
    text = answer.strip().replace("**", "")
    if truncated and not text.endswith((".", "!", "?")):
        cut = max(text.rfind("."), text.rfind("!"), text.rfind("?"))
        if cut > 0:
            text = text[:cut + 1]
    q = question.strip().rstrip("?.! ")
    if q and normalize(text).startswith(normalize(q)):
        text = text[len(q):].lstrip(" ?.!:-\n")
    sentences = [s for s in SENT_SPLIT_RE.split(text) if s.strip()]
    seen, unique = set(), []
    for s in sentences:
        key = normalize(s)
        if key not in seen:
            seen.add(key)
            unique.append(s.strip())
    if len(unique) < len(sentences):
        text = " ".join(unique)
    return text.strip()


def _canon(number: str) -> str:
    return number.replace(".", "").replace(",", "")


def ungrounded_numbers(answer: str, context: str, question: str = "") -> List[str]:
    """Numbers in the answer that the retrieved context does not contain.

    Quantities the customer typed may be echoed back ("beli 30 unit"), but a price
    (Rp...) must always come from the context. List numbering is ignored.
    """
    answer = LIST_MARKER_RE.sub("", answer)
    grounded = {_canon(n) for n in NUM_RE.findall(context)}
    echoed = {_canon(n) for n in NUM_RE.findall(question)}
    prices = {_canon(n) for n in PRICE_RE.findall(answer)}
    bad = []
    for n in NUM_RE.findall(answer):
        c = _canon(n)
        if c in grounded or (c in echoed and c not in prices):
            continue
        bad.append(n)
    return bad


def is_unusable(answer: str, question: str) -> bool:
    """Answers that must never be cached: refusals, empty text, or an echo of the question."""
    a = normalize(answer).rstrip("?.! ")
    return not a or FALLBACK.lower()[:40] in answer.lower() or a == normalize(question).rstrip("?.! ")
