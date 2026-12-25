import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import main  # noqa: E402
from rag import providers  # noqa: E402
from rag.text import FALLBACK, chunk_words, ungrounded_numbers  # noqa: E402

KEYS = ["DATABASE_URL", "POSTGRES_URL", "GEMINI_API_KEY", "JINA_API_KEY", "GROQ_API_KEY",
        "ADMIN_API_KEY", "RERANK_THRESHOLD", "LEXICAL_THRESHOLD"]


@pytest.fixture
def client(monkeypatch):
    for k in KEYS:
        monkeypatch.delenv(k, raising=False)
    main._store = None
    main._hits.clear()
    return TestClient(main.app)


def ask(client, q):
    return client.post("/api/chat", json={"instruction": q}).json()


@pytest.mark.parametrize("question, expected", [
    ("Berapa lama garansi produk?", "1 tahun"),
    ("Bagaimana cara retur barang?", "retur"),
    ("Berapa lama pengiriman reguler?", "2-4 hari"),
    ("Berapa harga kertas HVS A4 80 gsm?", "Rp56.000"),
    ("Apakah dapat diskon kalau beli 30 unit?", "10 persen"),
])
def test_demo_mode_answers_from_the_documents(client, question, expected):
    body = ask(client, question)
    assert expected in body["response"]
    assert body["sources"] and body["trace"]["decision"] == "quoted"


@pytest.mark.parametrize("question", [
    "Apa itu RAG dan bagaimana cara kerjanya?", "Berapa harga saham Tesla hari ini?", "halo siapa kamu",
])
def test_demo_mode_refuses_off_topic(client, question):
    body = ask(client, question)
    assert body["response"] == FALLBACK and body["trace"]["decision"] == "refused_gate"


def test_cache_then_dislike_clears_it(client):
    first = ask(client, "Berapa lama garansi produk?")
    second = ask(client, "  berapa LAMA garansi   produk?")
    assert second["cached"] and second["chat_history_id"] == first["chat_history_id"]
    client.post("/api/react", json={"chat_history_id": first["chat_history_id"], "reaction": "dislike"})
    assert not ask(client, "Berapa lama garansi produk?")["cached"]
    assert client.get("/api/stats").json()["rows"][0]["type"] == "dislike"


def test_regenerate_and_unknown_ids(client):
    first = ask(client, "Berapa lama garansi produk?")
    again = client.post("/api/regenerate", json={"chat_history_id": first["chat_history_id"]}).json()
    assert again["chat_history_id"] != first["chat_history_id"] and "cacheable" not in again
    assert client.post("/api/react", json={"chat_history_id": 999, "reaction": "like"}).status_code == 404
    assert client.post("/api/regenerate", json={"chat_history_id": 999}).status_code == 404


def test_upload_needs_key_and_rejects_duplicates(client, monkeypatch):
    files = {"file": ("a.txt", b"Toko Emerald buka pukul 9 sampai 17.", "text/plain")}
    assert client.post("/api/add_knowledge?document_id=jam", files=files).status_code == 503
    monkeypatch.setenv("ADMIN_API_KEY", "s3cret")
    assert client.post("/api/add_knowledge?document_id=jam", files=files).status_code == 401
    ok = client.post("/api/add_knowledge?document_id=jam", files=files, headers={"X-API-Key": "s3cret"})
    assert ok.json() == {"document_id": "jam", "chunks": 1}
    dup = client.post("/api/add_knowledge?document_id=jam", files=files, headers={"X-API-Key": "s3cret"})
    assert dup.status_code == 409


def fake_models(monkeypatch, reply):
    monkeypatch.setenv("GROQ_API_KEY", "x")
    monkeypatch.setattr(providers, "generate", lambda *a: (reply, "fake-model", False))


@pytest.mark.parametrize("reply, decision", [
    ("Garansi berlaku 1 tahun.", "answered"),
    ("Garansi berlaku 9 tahun.", "refused_numbers"),
    ("TIDAK_ADA", "refused_model"),
])
def test_guardrails_on_model_output(client, monkeypatch, reply, decision):
    fake_models(monkeypatch, reply)
    assert ask(client, "Berapa lama garansi produk?")["trace"]["decision"] == decision


def test_model_outage_falls_back_and_is_not_cached(client, monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "x")

    def boom(*a):
        raise providers.ProviderError("api.groq.com 500")

    monkeypatch.setattr(providers, "generate", boom)
    assert ask(client, "Berapa lama garansi produk?")["trace"]["decision"] == "quoted"
    assert not ask(client, "Berapa lama garansi produk?")["cached"]


def test_echoed_quantity_is_fine_but_echoed_price_is_not():
    assert ungrounded_numbers("Pembelian 30 unit dapat 10%.", "di atas 20 unit potongan 10 persen", "beli 30 unit") == []
    assert ungrounded_numbers("Harganya Rp1.000.", "Harga Rp56.000", "harganya 1.000 kan?") == ["1.000"]
    assert ungrounded_numbers("1. Buka menu\n2. Pilih", "tanpa angka") == []


def test_chunking_overlaps():
    chunks = chunk_words(" ".join(map(str, range(100))), size=60, overlap=15)
    assert len(chunks) == 2 and chunks[1].split()[0] == "45"
