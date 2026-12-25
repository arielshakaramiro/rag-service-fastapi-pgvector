# Self-hosted GPU version

The original service: Llama 3.1 8B (GGUF, llama.cpp), nomic-embed and bge-reranker-v2-m3 on your own GPU.
All measured results in the main README come from this version.

```bash
cd local
pip install -r requirements.txt
export DB_PASSWORD=... ADMIN_API_KEY=... RERANK_THRESHOLD=0.01
python init_db.py
uvicorn app:app --port 8000
```

For GPU inference, install `llama-cpp-python` with `CMAKE_ARGS="-DGGML_CUDA=on"`.
In Colab, open `rag_service_fastapi_pgvector.ipynb` and upload `../backend/data/katalog_produk_emerald.pdf` when asked.
The notebook also writes a small Streamlit dashboard; the web app's Analytics page replaces it.
