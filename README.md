<div align="center">

<img src="docs/readme/header.svg" width="100%" alt="Emerald RAG: a support bot that knows when not to answer">

<p>
  <a href="https://cdn.jsdelivr.net/gh/arielshakaramiro/emerald-rag@0a12390a902467c40232ea1589de758fe11bcf64/docs/demo.mp4"><img src="docs/readme/button-demo.svg" height="48" alt="Watch the demo (0:36)"></a>&nbsp;&nbsp;
  <a href="https://rag-service-fastapi-pgvector.vercel.app"><img src="docs/readme/button-live.svg" height="48" alt="Open the live app"></a>
</p>

[![CI](https://github.com/arielshakaramiro/emerald-rag/actions/workflows/ci.yml/badge.svg)](https://github.com/arielshakaramiro/emerald-rag/actions/workflows/ci.yml)
[![Next.js 16](https://img.shields.io/badge/Next.js_16-07181c?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-07181c?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![PostgreSQL + pgvector](https://img.shields.io/badge/PostgreSQL_%2B_pgvector-07181c?logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)
[![License: MIT](https://img.shields.io/badge/License-MIT-07181c)](LICENSE)

[Bahasa Indonesia](README.id.md)

</div>

<br>

<a href="https://cdn.jsdelivr.net/gh/arielshakaramiro/emerald-rag@0a12390a902467c40232ea1589de758fe11bcf64/docs/demo.mp4"><img src="docs/readme/demo-loop.webp" width="100%" alt="Animated preview of Emerald RAG: a question, its scores and a refusal"></a>

<p align="center"><sub>Silent preview. Click it, or the demo button, to watch with sound.</sub></p>

Customer service RAG for a fictional office supply store, in Indonesian. FastAPI and pgvector retrieve, a reranker decides whether the documents cover the question, a language model answers, and a number check blocks prices or durations that are not in the source. The web console shows every score behind each decision.

## What you can do

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/readme/card-answer.jpg" alt="Get an answer with its source">
<h3>Get an answer with its source</h3>
An Indonesian question gets a short answer and the document it came from.
</td>
<td width="50%" valign="top">
<img src="docs/readme/card-scores.jpg" alt="See every score">
<h3>See every score</h3>
Each retrieved chunk is plotted against the threshold.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/readme/card-refusal.jpg" alt="Watch it refuse">
<h3>Watch it refuse</h3>
When nothing clears the gate, no language model is called.
</td>
<td width="50%" valign="top">
<img src="docs/readme/card-calibration.jpg" alt="Compare the two scores">
<h3>Compare the two scores</h3>
Why cosine similarity alone did not work on the self-hosted run.
</td>
</tr>
</table>

## Two ways to run the models

| | Web app (`backend/`, `frontend/`) | Self-hosted (`local/`) |
|---|---|---|
| Embeddings | gemini-embedding-001 (768 dim) | nomic-embed-text-v1.5 |
| Reranker | jina-reranker-v2-base-multilingual | bge-reranker-v2-m3 |
| Language model | gpt-oss-20b on Groq, Gemini as backup | Llama 3.1 8B fine-tuned for Indonesian |
| Runs on | Vercel | A GPU (Colab) |

The measured results below come from the self-hosted version. Scores from a different model are on a different scale, so the web app needs its own threshold (see Calibrate).

## Architecture

```mermaid
flowchart LR
    Q[Question] --> C{Cached?}
    C -- yes --> A[Answer]
    C -- no --> E[Embed]
    E --> V[(pgvector HNSW<br/>top 10)]
    V --> R[Reranker]
    R --> T{Above threshold?}
    T -- no --> F[Refusal, no model call]
    T -- yes --> L[Language model<br/>top 3 chunks]
    L --> G[Number check]
    G --> A
```

## Demo mode

With no environment variables the app still works: documents are held in memory, search and gating use keyword matching, and answers are sentences quoted from the source. The header says "Demo mode", so nobody mistakes it for the full pipeline. History and feedback are lost on restart.

## Deploy to Vercel

1. Import this repository in Vercel. `vercel.json` defines two [Services](https://vercel.com/docs/services) (in beta): Next.js and FastAPI on one domain.
2. Deploy. It starts in demo mode.
3. For the full pipeline, add the variables from [`.env.example`](.env.example) in Project Settings and redeploy.
4. Load the documents into the database once:

```bash
curl -X POST https://YOUR-APP.vercel.app/api/admin/seed -H "X-API-Key: $ADMIN_API_KEY"
```

## Calibrate

```bash
cd backend
export GEMINI_API_KEY=... JINA_API_KEY=...
python scripts/calibrate.py
```

Put the suggested `RERANK_THRESHOLD` in Vercel. Until then the default is 0.1, the trace says it is uncalibrated, and the model's own "not in the context" reply acts as a second gate.

## Run locally

```bash
cd backend && pip install -r requirements-dev.txt && uvicorn main:app --port 8000
cd frontend && npm install && npm run dev      # second terminal, http://localhost:3000
cd backend && pytest
```

## API

Interactive reference at `/api/docs`.

| Endpoint | Purpose |
|---|---|
| `POST /api/chat` | Answer a question, with the trace |
| `POST /api/regenerate`, `POST /api/react` | Feedback; a dislike or regeneration clears the cached answer |
| `GET /api/search` | Scores only, for debugging |
| `GET /api/knowledge`, `GET /api/stats`, `GET /api/health` | Data for the pages |
| `POST /api/add_knowledge`, `POST /api/admin/seed` | Require the `X-API-Key` header |

## Measured results (self-hosted version)

All numbers come from the executed notebook, run on a Colab NVIDIA A100 40GB GPU.

### Ingestion and validation

| Check | Result |
|---|---|
| Three FAQ texts | 200, one chunk each |
| Same `document_id` again | **409** `document_id 'faq_produk' sudah ada.` |
| Upload without API key | **401** `API key tidak valid.` |
| PDF catalog | 200, 13 chunks |
| Reaction for an unknown `chat_history_id` | **404** |

### Cosine similarity cannot separate relevant from irrelevant here

![Cosine vs reranker](images/cosine-vs-reranker.png)

On the same nine calibration questions, the lowest relevant cosine score (0.6967) is lower than the highest irrelevant one (0.7149), so no cosine threshold works. The reranker leaves a clear gap: 0.0229 for the lowest relevant question against 0.0006 for the highest irrelevant one. `RERANK_THRESHOLD` is set to 0.01.

### The prompt, not retrieval, caused the refusals

![Prompt style diagnostic](images/prompt-style-diagnostic.png)

With identical retrieved context, a prompt that gave the model a fixed refusal sentence to use made it refuse three of four answerable questions. Moving the question into the Alpaca `Instruction` slot and leaving the refusal decision to the reranker brought that to zero.

### Chat

| Question | Answer (shortened) | Latency |
|---|---|---|
| Berapa lama garansi produk? | 1 year from purchase, claim via app or official store | 0.60 s |
| Bagaimana cara retur barang? | Return window and all four steps from the catalog | 2.17 s |
| Berapa harga kertas HVS A4 80 gsm? | Rp56.000 per rim | 0.44 s |
| Ada tinta printer apa saja? | The three ink and toner products | 1.97 s |
| Apakah dapat diskon kalau beli 30 unit? | 10% discount for more than 20 units | 0.38 s |
| Apa itu RAG dan bagaimana cara kerjanya? | Refused, LLM not called | 0.13 s |
| Berapa harga saham Tesla hari ini? | Refused, LLM not called | 0.13 s |
| Same garansi question, different casing and spacing | Served from cache | 0.02 s |

After a dislike on the cached garansi answer, the next request was generated again (not served from cache), and `/regenerate` replaced the cache entry.

## Guardrails

- **Refusal at the gate.** Nothing above the threshold means a fixed refusal and no model call.
- **Refusal by the model.** The web app also lets the model reply that the context has no answer.
- **Number grounding.** Every number in an answer must appear in the retrieved text. A quantity the customer typed may be echoed back; a price may not.
- **Cache hygiene.** Refusals are never cached, and disliked answers are removed.
- **Public endpoints.** Questions are limited to 500 characters and 30 requests per minute per client on each server instance.

## Limitations

- The hosted models in the web app have not been evaluated on a labelled set yet; only the self-hosted numbers above are measured.
- The number check verifies that a number appears in the context, not that it is used correctly.
- The reranker threshold was calibrated on nine questions, which is too few to generalise.
- The cache is exact-match after lowercasing, so paraphrases miss it.
- The rate limit is per instance. Use provider spending limits as the real safeguard.
- Keyword demo mode only understands wording close to the documents.

## Data

Three short FAQ texts and a synthetic PDF catalog of 17 office products, all written for this project. The company, products and prices are not real.

## License

[MIT](LICENSE)
