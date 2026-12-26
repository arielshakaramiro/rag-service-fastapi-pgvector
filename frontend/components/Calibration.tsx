"use client";
import { useState } from "react";
import { ScorePlot, type Scale } from "./ScorePlot";

// Measured in ../../local/rag_service_fastapi_pgvector.ipynb (nomic-embed + bge-reranker-v2-m3, A100).
const DATA = [
  { q: "Berapa lama garansi produk?", en: "How long is the warranty?", ok: true, cosine: 0.7354, rerank: 0.9809 },
  { q: "Bagaimana cara retur barang?", en: "How do I return an item?", ok: true, cosine: 0.7854, rerank: 0.9831 },
  { q: "Berapa lama pengiriman reguler?", en: "How long is regular shipping?", ok: true, cosine: 0.7593, rerank: 0.9954 },
  { q: "Berapa harga kertas HVS A4 80 gsm?", en: "Price of A4 80 gsm paper?", ok: true, cosine: 0.7938, rerank: 0.9917 },
  { q: "Ada tinta printer apa saja?", en: "Which printer inks do you have?", ok: true, cosine: 0.6967, rerank: 0.2725 },
  { q: "Apakah dapat diskon kalau beli 30 unit?", en: "Discount for 30 units?", ok: true, cosine: 0.7284, rerank: 0.0229 },
  { q: "Apa itu RAG dan bagaimana cara kerjanya?", en: "What is RAG? (off topic)", ok: false, cosine: 0.7149, rerank: 0.0006 },
  { q: "Berapa harga saham Tesla hari ini?", en: "Tesla stock price? (off topic)", ok: false, cosine: 0.6862, rerank: 0.0000 },
  { q: "halo siapa kamu", en: "Hi, who are you? (off topic)", ok: false, cosine: 0.5928, rerank: 0.0002 },
];

const COSINE: Scale = { min: 0.55, max: 0.82, ticks: [0.55, 0.6, 0.65, 0.7, 0.75, 0.8] };
const RERANK: Scale = { min: 0.00001, max: 1.4, log: true, ticks: [0.00001, 0.0001, 0.001, 0.01, 0.1, 1], format: (n) => (n < 0.001 ? n.toExponential(0) : String(n)) };

export function Calibration() {
  const [mode, setMode] = useState<"cosine" | "rerank">("cosine");
  const rerank = mode === "rerank";
  return (
    <div className="rounded-2xl border border-line bg-panel p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div role="group" aria-label="Score shown" className="flex rounded-lg border border-line bg-ink p-1">
          {([["cosine", "Cosine similarity"], ["rerank", "Reranker score"]] as const).map(([key, label]) => (
            <button key={key} onClick={() => setMode(key)} aria-pressed={mode === key}
              className={`rounded-md px-3.5 py-2 text-sm font-semibold ${mode === key ? "bg-text text-ink" : "text-muted hover:text-text"}`}>{label}</button>
          ))}
        </div>
        <p className="flex gap-4 text-sm text-muted">
          <span className="flex items-center gap-2"><span className="size-3 rounded-full bg-pass" />Should answer</span>
          <span className="flex items-center gap-2"><span className="size-3 rounded-full bg-stop" />Should refuse</span>
        </p>
      </div>
      <p className="my-4 min-h-12 max-w-2xl text-pretty" aria-live="polite">
        {rerank
          ? "The reranker separates them. A threshold of 0.01 (the white line, log scale) refuses all three off-topic questions before any model is called."
          : "Cosine similarity mixes them up. An off-topic question scores 0.715, above a real one at 0.697, so no threshold in the red band works."}
      </p>
      <ScorePlot caption="Scores for nine calibration questions" scale={rerank ? RERANK : COSINE}
        threshold={rerank ? 0.01 : undefined} band={rerank ? undefined : [0.6967, 0.7149]}
        rows={DATA.map((d) => ({ key: d.q, label: d.q, sub: d.en, value: rerank ? d.rerank : d.cosine, tone: d.ok ? "pass" : "stop" }))} />
    </div>
  );
}
