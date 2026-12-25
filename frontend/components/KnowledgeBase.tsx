"use client";
import { Upload } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, type Knowledge } from "@/lib/api";

export function KnowledgeBase() {
  const [data, setData] = useState<Knowledge | null>(null);
  const [error, setError] = useState("");
  const [doc, setDoc] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api<Knowledge>("/knowledge").then(setData).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const chunks = (data?.chunks ?? []).filter((c) => (!doc || c.document_id === doc) && c.chunk_text.toLowerCase().includes(query.toLowerCase()));

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = new FormData(form);
    const body = new FormData();
    body.set("file", fields.get("file") as File);
    setBusy(true);
    setStatus(null);
    try {
      const r = await api<{ document_id: string; chunks: number }>(
        `/add_knowledge?document_id=${encodeURIComponent(String(fields.get("id")))}`,
        { method: "POST", body, headers: { "X-API-Key": String(fields.get("key")) } },
      );
      setStatus({ ok: true, text: `Added ${r.document_id} as ${r.chunks} chunks.` });
      form.reset();
      load();
    } catch (err) {
      setStatus({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="py-8">
      <h1 className="text-3xl font-bold">Knowledge base</h1>
      <p className="mt-1 max-w-2xl text-muted">Everything the assistant is allowed to say comes from these chunks of up to 60 words, overlapping by 15.</p>
      {error && <p role="alert" className="mt-4 text-stop">{error}</p>}

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label="Chunks">
          <div className="flex flex-wrap gap-2">
            {[{ document_id: null as string | null, chunks: data?.chunks.length ?? 0 }, ...(data?.documents ?? [])].map((d) => (
              <button key={d.document_id ?? "all"} aria-pressed={doc === d.document_id} onClick={() => setDoc(d.document_id)}
                className={`btn !min-h-10 ${doc === d.document_id ? "btn-primary" : ""}`}>
                {d.document_id ?? "All documents"} <span className="num opacity-70">{d.chunks}</span>
              </button>
            ))}
          </div>
          <label className="sr-only" htmlFor="filter">Filter chunks</label>
          <input id="filter" className="field mt-4" placeholder="Filter by text" value={query} onChange={(e) => setQuery(e.target.value)} />
          {!data && !error && <p className="pending mt-6 text-muted">Loading documents</p>}
          {data && !chunks.length && <p className="mt-6 text-muted">No chunk contains that text. Clear the filter to see them all.</p>}
          <ul className="mt-4 divide-y divide-line">
            {chunks.map((c, i) => (
              <li key={i} className="py-4">
                <p className="text-sm text-pass">{c.document_id}</p>
                <p className="mt-1 text-pretty">{c.chunk_text}</p>
              </li>
            ))}
          </ul>
        </section>

        <form onSubmit={upload} className="h-fit space-y-4 rounded-2xl border border-line bg-panel p-5">
          <h2 className="text-xl font-bold">Add a document</h2>
          <p className="text-sm text-muted">PDF or TXT up to 4 MB. Only the site owner has the key.</p>
          <label className="block text-sm">Document ID<input name="id" required maxLength={80} className="field mt-1" /></label>
          <label className="block text-sm">Admin API key<input name="key" type="password" required autoComplete="off" className="field mt-1" /></label>
          <label className="block text-sm">File<input name="file" type="file" required accept=".pdf,.txt,application/pdf,text/plain" className="field mt-1 py-2 text-sm" /></label>
          <button className="btn btn-primary w-full" disabled={busy}><Upload size={16} />{busy ? "Uploading" : "Upload document"}</button>
          {status && <p role="status" className={`text-sm ${status.ok ? "text-pass" : "text-stop"}`}>{status.text}</p>}
        </form>
      </div>
    </div>
  );
}
