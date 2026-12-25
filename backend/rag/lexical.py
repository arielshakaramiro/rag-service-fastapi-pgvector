"""Keyword retrieval used when no embedding or reranker key is configured."""
import math
import re
from typing import List

STOPWORDS = set("""
ada adalah agar akan apa apakah atau bagaimana bagi bahwa berapa bisa boleh buat dalam dan dapat dari
dengan di dong hari ini itu jika juga kalau kami kamu ke kenapa mana mau saja sama saya sebuah seperti
siapa sih tentang tersedia tolong untuk yang ya anda halo hai cara kerja
""".split())


# A few everyday variants of the words used in the bundled documents.
SYNONYMS = {"pembelian": "beli", "membeli": "beli", "potongan": "diskon", "pengiriman": "kirim",
            "dikirim": "kirim", "pengembalian": "retur"}


def tokens(text: str) -> List[str]:
    out = []
    for word in re.findall(r"[a-z0-9]+", text.lower()):
        for suffix in ("nya", "kah", "lah"):
            if word.endswith(suffix) and len(word) > len(suffix) + 3:
                word = word[: -len(suffix)]
        if word not in STOPWORDS:
            out.append(SYNONYMS.get(word, word))
    return out


def scores(question: str, documents: List[str]) -> List[float]:
    """IDF-weighted share of the question's keywords that each document contains (0 to 1)."""
    terms = set(tokens(question))
    if not terms or not documents:
        return [0.0] * len(documents)
    docs = [set(tokens(d)) for d in documents]
    n = len(docs)
    idf = {t: math.log(1 + (n - df + 0.5) / (df + 0.5)) for t in terms for df in [sum(t in d for d in docs)]}
    total = sum(idf.values())
    return [sum(idf[t] for t in terms & d) / total for d in docs]


def extract_answer(question: str, chunks: List[str], sentences: int = 2) -> str:
    """Quote the sentences that best match the question. No language model involved."""
    pool, seen = [], set()
    for chunk in chunks:
        for s in re.split(r"(?<=[.!?])\s+", chunk):
            s = s.strip()
            if s and s.lower() not in seen:
                seen.add(s.lower())
                pool.append(s)
    if not pool:
        return ""
    ranked = sorted(zip(scores(question, pool), range(len(pool))), key=lambda p: (-p[0], p[1]))
    picked = sorted(i for score, i in ranked[:sentences] if score > 0)
    if picked and "harga" in question.lower() and not any("Harga:" in pool[i] for i in picked):
        best = ranked[0][1]
        price = next((i for i in range(best, len(pool)) if "Harga:" in pool[i]), None)
        if price is not None:
            picked = sorted({best, price})
    return " ".join(pool[i] for i in picked)
