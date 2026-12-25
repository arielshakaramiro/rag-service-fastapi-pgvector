"""Print gate scores for labelled questions and suggest a threshold:  python scripts/calibrate.py

Reranker scores differ between models, so recalibrate whenever the model changes.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from rag import pipeline, settings  # noqa: E402
from rag.store import MemoryStore  # noqa: E402

RELEVANT = [
    "berapa lama garansi produk?", "bagaimana cara retur barang?", "berapa lama pengiriman reguler?",
    "berapa harga kertas hvs a4 80 gsm?", "ada tinta printer apa saja?", "apakah dapat diskon kalau beli 30 unit?",
]
IRRELEVANT = ["apa itu rag dan bagaimana cara kerjanya?", "berapa harga saham tesla hari ini?", "halo siapa kamu"]

s, store = settings.load(), MemoryStore()


def top(question):
    trace = {"timings_ms": {}, "notes": []}
    pipeline.retrieve(s, store, question, trace)
    for note in trace["notes"]:
        print("  !", note)
    return trace["candidates"][0]["score"], trace["gate"]


results = {}
for label, questions in (("relevant", RELEVANT), ("irrelevant", IRRELEVANT)):
    results[label] = []
    for q in questions:
        score, gate = top(q)
        results[label].append(score)
        print(f"{label:<10} {gate:<7} {score:.4f}  {q}")

low, high = min(results["relevant"]), max(results["irrelevant"])
variable = "RERANK_THRESHOLD" if s.jina_key else "LEXICAL_THRESHOLD"
if low > high:
    print(f"\nSeparable. Suggested {variable}={(low + high) / 2:.4f}")
else:
    print(f"\nNot separable: lowest relevant {low:.4f}, highest irrelevant {high:.4f}.")
