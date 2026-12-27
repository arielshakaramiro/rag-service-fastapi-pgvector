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

[English](README.md)

</div>

<br>

<a href="https://cdn.jsdelivr.net/gh/arielshakaramiro/emerald-rag@0a12390a902467c40232ea1589de758fe11bcf64/docs/demo.mp4"><img src="docs/readme/demo-loop.webp" width="100%" alt="Animated preview of Emerald RAG: a question, its scores and a refusal"></a>

<p align="center"><sub>Pratinjau tanpa suara. Klik gambar atau tombol demo untuk menonton dengan suara.</sub></p>

RAG customer service untuk toko perlengkapan kantor fiktif, dalam Bahasa Indonesia. FastAPI dan pgvector mengambil kandidat, reranker memutuskan apakah dokumen mencakup pertanyaannya, model bahasa menjawab, lalu pemeriksaan angka memblokir harga atau durasi yang tidak ada di sumber. Konsol web menampilkan semua skor di balik setiap keputusan.

## Yang bisa dilakukan

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/readme/card-answer.jpg" alt="Jawaban beserta sumbernya">
<h3>Jawaban beserta sumbernya</h3>
Pertanyaan dijawab singkat, lengkap dengan dokumen asalnya.
</td>
<td width="50%" valign="top">
<img src="docs/readme/card-scores.jpg" alt="Semua skor terlihat">
<h3>Semua skor terlihat</h3>
Setiap chunk yang diambil ditampilkan terhadap threshold.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/readme/card-refusal.jpg" alt="Menolak dengan jelas">
<h3>Menolak dengan jelas</h3>
Kalau tidak ada yang lolos, model bahasa tidak dipanggil.
</td>
<td width="50%" valign="top">
<img src="docs/readme/card-calibration.jpg" alt="Bandingkan dua skor">
<h3>Bandingkan dua skor</h3>
Kenapa cosine similarity saja tidak cukup pada versi self-hosted.
</td>
</tr>
</table>

## Dua cara menjalankan model

| | Web app (`backend/`, `frontend/`) | Self-hosted (`local/`) |
|---|---|---|
| Embedding | gemini-embedding-001 (768 dimensi) | nomic-embed-text-v1.5 |
| Reranker | jina-reranker-v2-base-multilingual | bge-reranker-v2-m3 |
| Model bahasa | gpt-oss-20b di Groq, cadangan Gemini | Llama 3.1 8B fine-tune bahasa Indonesia |
| Berjalan di | Vercel | GPU (Colab) |

Angka hasil di bawah berasal dari versi self-hosted. Skala skor tiap model berbeda, jadi web app perlu kalibrasi sendiri.

## Mode demo

Tanpa environment variable, aplikasi tetap jalan: dokumen disimpan di memori, pencarian memakai kata kunci, dan jawaban berupa kalimat yang dikutip dari sumber. Header menampilkan "Demo mode". Riwayat dan feedback hilang saat server restart.

## Deploy ke Vercel

1. Impor repo ini di Vercel. `vercel.json` mendefinisikan dua [Services](https://vercel.com/docs/services) (masih beta): Next.js dan FastAPI di satu domain.
2. Deploy. Aplikasi mulai dalam mode demo.
3. Untuk pipeline penuh, isi variabel dari [`.env.example`](.env.example) di Project Settings lalu redeploy.
4. Muat dokumen ke database sekali saja:

```bash
curl -X POST https://APLIKASIMU.vercel.app/api/admin/seed -H "X-API-Key: $ADMIN_API_KEY"
```

## Kalibrasi

```bash
cd backend
export GEMINI_API_KEY=... JINA_API_KEY=...
python scripts/calibrate.py
```

Masukkan `RERANK_THRESHOLD` yang disarankan ke Vercel. Sebelum itu nilai bawaannya 0,1 dan trace menandainya belum dikalibrasi.

## Menjalankan di komputer

```bash
cd backend && pip install -r requirements-dev.txt && uvicorn main:app --port 8000
cd frontend && npm install && npm run dev      # terminal kedua, http://localhost:3000
cd backend && pytest
```

## Hasil terukur (versi self-hosted)

Semua angka berasal dari notebook yang sudah dijalankan di GPU NVIDIA A100 40GB di Colab.

### Ingestion dan validasi

| Pengecekan | Hasil |
|---|---|
| Tiga teks FAQ | 200, masing-masing satu chunk |
| `document_id` yang sama diunggah lagi | **409** `document_id 'faq_produk' sudah ada.` |
| Unggah tanpa API key | **401** `API key tidak valid.` |
| Katalog PDF | 200, 13 chunk |
| Reaksi untuk `chat_history_id` yang tidak ada | **404** |

### Cosine similarity tidak bisa memisahkan pertanyaan relevan dan tidak relevan

![Cosine vs reranker](images/cosine-vs-reranker.png)

Pada sembilan pertanyaan kalibrasi yang sama, skor cosine relevan terendah (0,6967) justru lebih rendah dari skor tidak relevan tertinggi (0,7149), jadi tidak ada threshold cosine yang berhasil. Reranker menyisakan celah yang jelas: 0,0229 untuk pertanyaan relevan terendah dan 0,0006 untuk pertanyaan tidak relevan tertinggi. `RERANK_THRESHOLD` diset ke 0,01.

### Penolakan disebabkan prompt, bukan retrieval

![Diagnostik gaya prompt](images/prompt-style-diagnostic.png)

Dengan konteks hasil retrieval yang sama persis, prompt yang memberi model kalimat penolakan siap pakai membuat model menolak tiga dari empat pertanyaan yang sebenarnya bisa dijawab. Setelah pertanyaan dipindah ke slot `Instruction` pada format Alpaca dan keputusan menolak diserahkan ke reranker, jumlah penolakan turun menjadi nol.

### Chat

| Pertanyaan | Jawaban (diringkas) | Latensi |
|---|---|---|
| Berapa lama garansi produk? | 1 tahun sejak pembelian, klaim lewat aplikasi atau toko resmi | 0,60 dtk |
| Bagaimana cara retur barang? | Batas waktu retur dan keempat langkah dari katalog | 2,17 dtk |
| Berapa harga kertas HVS A4 80 gsm? | Rp56.000 per rim | 0,44 dtk |
| Ada tinta printer apa saja? | Tiga produk tinta dan toner | 1,97 dtk |
| Apakah dapat diskon kalau beli 30 unit? | Diskon 10% untuk pembelian lebih dari 20 unit | 0,38 dtk |
| Apa itu RAG dan bagaimana cara kerjanya? | Ditolak, LLM tidak dipanggil | 0,13 dtk |
| Berapa harga saham Tesla hari ini? | Ditolak, LLM tidak dipanggil | 0,13 dtk |
| Pertanyaan garansi yang sama, beda huruf besar dan spasi | Diambil dari cache | 0,02 dtk |

Setelah jawaban garansi di cache diberi dislike, permintaan berikutnya dibuat ulang (tidak diambil dari cache), lalu `/regenerate` mengganti isi cache.

## Guardrail

- **Ditolak di gerbang:** tidak ada chunk di atas threshold berarti penolakan tetap, tanpa memanggil model.
- **Ditolak oleh model:** di web app, model juga boleh menyatakan konteks tidak memuat jawaban.
- **Pemeriksaan angka:** semua angka di jawaban harus ada di teks sumber. Jumlah yang diketik pelanggan boleh diulang, harga tidak.
- **Kebersihan cache:** penolakan tidak di-cache, jawaban yang di-dislike dihapus.
- **Endpoint publik:** pertanyaan maksimal 500 karakter dan 30 permintaan per menit per klien di tiap instance.

## Keterbatasan

- Model hosted di web app belum dievaluasi pada set berlabel; yang terukur baru versi self-hosted.
- Pemeriksaan angka hanya memastikan angkanya ada, bukan dipakai dengan benar.
- Threshold reranker dikalibrasi pada sembilan pertanyaan, terlalu sedikit untuk digeneralisasi.
- Cache hanya cocok persis, jadi parafrase tidak kena.
- Mode demo hanya memahami susunan kata yang dekat dengan dokumen.

## Data

Tiga teks FAQ pendek dan katalog PDF sintetis berisi 17 produk. Perusahaan, produk, dan harganya tidak nyata.

## Lisensi

[MIT](LICENSE)
