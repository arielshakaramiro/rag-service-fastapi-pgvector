"use client";
import { ArrowUp, RefreshCw, ThumbsDown, ThumbsUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, post, type ChatResult, type Health } from "@/lib/api";
import { TracePanel } from "./TracePanel";

type Turn = { key: number; question: string; result?: ChatResult; error?: string; reaction?: "like" | "dislike"; note?: string };

const SAMPLES = [
  ["Berapa lama garansi produk?", "Warranty length"],
  ["Bagaimana cara retur barang?", "Returns"],
  ["Berapa harga kertas HVS A4 80 gsm?", "Paper price"],
  ["Apakah dapat diskon kalau beli 30 unit?", "Bulk discount"],
  ["Berapa harga saham Tesla hari ini?", "Off topic, should refuse"],
];

export function Console() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const counter = useRef(0);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { api<Health>("/health").then(setHealth).catch(() => {}); }, []);
  useEffect(() => { if (turns.length) end.current?.scrollIntoView({ block: "nearest" }); }, [turns]);

  const patch = (key: number, change: Partial<Turn>) => setTurns((all) => all.map((t) => (t.key === key ? { ...t, ...change } : t)));

  async function run(question: string, request: () => Promise<ChatResult>) {
    const key = ++counter.current;
    setBusy(true);
    setSelected(key);
    setTurns((all) => [...all, { key, question }]);
    try {
      patch(key, { result: await request() });
    } catch (e) {
      patch(key, { error: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function ask(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setDraft("");
    run(question, () => post<ChatResult>("/chat", { instruction: question }));
  }

  async function react(turn: Turn, reaction: "like" | "dislike") {
    try {
      const r = await post<{ persistent: boolean }>("/react", { chat_history_id: turn.result!.chat_history_id, reaction });
      patch(turn.key, {
        reaction,
        note: [reaction === "dislike" ? "Removed from the cache." : "Saved.", r.persistent ? "" : "Demo mode keeps this until the server restarts."].join(" "),
      });
    } catch (e) {
      patch(turn.key, { note: (e as Error).message });
    }
  }

  const shown = turns.find((t) => t.key === selected);

  return (
    <div className="grid gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <section aria-labelledby="chat" className="flex min-h-[32rem] flex-col">
        <h1 id="chat" className="text-3xl font-bold">Ask Emerald</h1>
        <p className="mt-1 text-muted">The knowledge base is in Indonesian, so ask in Indonesian.</p>

        <div className="mt-6 flex-1 space-y-6" aria-live="polite">
          {!turns.length && (
            <ul className="space-y-2">
              {SAMPLES.map(([q, hint]) => (
                <li key={q}>
                  <button onClick={() => ask(q)} className="flex w-full flex-wrap items-baseline justify-between gap-x-4 rounded-lg border border-line px-4 py-3 text-left hover:border-muted hover:bg-panel">
                    <span>{q}</span><span className="text-sm text-muted">{hint}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {turns.map((t) => (
            <article key={t.key}>
              <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-raise px-4 py-2.5">{t.question}</p>
              <div className={`mt-3 border-l-2 pl-4 ${t.error || t.result?.trace.decision?.startsWith("refused") ? "border-stop" : "border-pass"}`}>
                {!t.result && !t.error && <p className="pending text-muted">Searching the documents</p>}
                {t.error && <p role="alert" className="text-stop">{t.error}</p>}
                {t.result && (
                  <>
                    <p className="whitespace-pre-line text-pretty">{t.result.response}</p>
                    <p className="mt-2 text-sm text-muted">
                      {t.result.cached ? "Served from cache" : t.result.sources.length ? `Sources: ${t.result.sources.join(", ")}` : "No source cleared the gate"}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button className="btn !min-h-10 !px-3" aria-label="Good answer" aria-pressed={t.reaction === "like"} disabled={!!t.reaction} onClick={() => react(t, "like")}>
                        <ThumbsUp size={16} className={t.reaction === "like" ? "text-pass" : ""} />
                      </button>
                      <button className="btn !min-h-10 !px-3" aria-label="Bad answer" aria-pressed={t.reaction === "dislike"} disabled={!!t.reaction} onClick={() => react(t, "dislike")}>
                        <ThumbsDown size={16} className={t.reaction === "dislike" ? "text-stop" : ""} />
                      </button>
                      <button className="btn !min-h-10 !px-3" disabled={busy}
                        onClick={() => run(t.question, () => post<ChatResult>("/regenerate", { chat_history_id: t.result!.chat_history_id, instruction: t.question }))}>
                        <RefreshCw size={16} />Regenerate
                      </button>
                      <button className="btn !min-h-10 !px-3 lg:!inline-flex" aria-pressed={selected === t.key} onClick={() => { setSelected(t.key); document.getElementById("trace")?.scrollIntoView({ block: "nearest" }); }}>Show trace</button>
                    </div>
                    {t.note && <p className="mt-2 text-sm text-muted" role="status">{t.note}</p>}
                  </>
                )}
              </div>
            </article>
          ))}
          <div ref={end} />
        </div>

        <form className="sticky bottom-0 mt-6 flex gap-2 bg-ink py-3" onSubmit={(e) => { e.preventDefault(); ask(draft); }}>
          <label htmlFor="q" className="sr-only">Your question</label>
          <input id="q" className="field" value={draft} maxLength={500} autoComplete="off" placeholder="Tulis pertanyaanmu" onChange={(e) => setDraft(e.target.value)} />
          <button className="btn btn-primary" disabled={busy || !draft.trim()} aria-label="Send question"><ArrowUp size={18} /></button>
        </form>
      </section>

      <TracePanel trace={shown?.result?.trace} health={health} />
    </div>
  );
}
