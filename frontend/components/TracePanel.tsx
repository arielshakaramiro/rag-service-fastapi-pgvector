import type { Health, Trace } from "@/lib/api";
import { ScorePlot, type Scale } from "./ScorePlot";

const DECISION: Record<NonNullable<Trace["decision"]>, [string, "pass" | "stop", string]> = {
  answered: ["Answered", "pass", "The model answered and every number was found in the sources."],
  quoted: ["Quoted from source", "pass", "No language model was used. The best matching sentences are shown as written."],
  cached: ["Served from cache", "pass", "This exact question was answered before, so nothing was retrieved or generated."],
  refused_gate: ["Refused at the gate", "stop", "No chunk scored high enough, so no language model was called."],
  refused_model: ["Refused by the model", "stop", "Chunks cleared the gate, but the model found no answer in them."],
  refused_numbers: ["Blocked by the number check", "stop", "The draft contained a number that is not in the sources."],
};

const LINEAR: Scale = { min: 0, max: 1, ticks: [0, 0.5, 1] };
const STEP_NAMES: Record<string, string> = { embed: "Embed", search: "Search", rerank: "Gate", generate: "Generate" };

export function TracePanel({ trace, health }: { trace?: Trace; health: Health | null }) {
  const decision = trace?.decision && DECISION[trace.decision];
  const steps = Object.entries(trace?.timings_ms ?? {}).filter(([k]) => k !== "total");
  return (
    <aside id="trace" aria-label="Retrieval trace" className="h-fit rounded-2xl border border-line bg-panel p-4 sm:p-6 lg:sticky lg:top-6">
      <h2 className="text-xl font-bold">Trace</h2>
      {health && (
        <p className="mt-1 text-sm text-muted">
          {health.database === "pgvector" ? "PostgreSQL with pgvector" : "In-memory store"}, {health.retrieval} search, {health.gate === "rerank" ? "reranker" : "keyword"} gate, {health.llm ?? "no language model"}.
        </p>
      )}
      {!decision && <p className="mt-6 text-muted">Ask a question to see which chunks were retrieved, how each one scored and why it was answered or refused.</p>}
      {trace && decision && (
        <div aria-live="polite">
          <p className={`mt-5 text-2xl font-bold font-display ${decision[1] === "pass" ? "text-pass" : "text-stop"}`}>{decision[0]}</p>
          <p className="text-muted">{decision[2]}</p>
          {!!trace.ungrounded?.length && <p className="mt-2 text-sm">Numbers not in the sources: <span className="num text-stop">{trace.ungrounded.join(", ")}</span></p>}

          {!!trace.candidates.length && (
            <>
              <h3 className="mb-1 mt-6 font-bold">{trace.gate === "rerank" ? "Reranker" : "Keyword"} scores</h3>
              <p className="mb-2 text-sm text-muted">
                The white line is the threshold, <span className="num">{trace.threshold}</span>.
                {trace.calibrated === false && " It has not been calibrated for this reranker."}
              </p>
              <ScorePlot narrow caption="Score of each retrieved chunk" scale={LINEAR} threshold={trace.threshold}
                rows={trace.candidates.slice(0, 6).map((c, i) => ({
                  key: `${i}-${c.document_id}`, label: c.document_id, sub: c.text, value: c.score, tone: c.used ? "pass" : c.passed ? "idle" : "stop",
                }))} />
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-semibold">Read the chunks</summary>
                <ol className="mt-3 space-y-3">
                  {trace.candidates.slice(0, 6).map((c, i) => (
                    <li key={i} className={`border-l-2 pl-3 text-sm ${c.used ? "border-pass" : "border-line"}`}>
                      <p className="num text-muted">{c.document_id}, score {c.score.toFixed(4)}{c.cosine !== null && `, cosine ${c.cosine.toFixed(4)}`}{c.used ? ", used in the answer" : ""}</p>
                      <p className="mt-1">{c.text}</p>
                    </li>
                  ))}
                </ol>
              </details>
            </>
          )}

          <dl className="num mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-4 text-sm">
            {[...steps, ["total", trace.timings_ms.total] as [string, number]].map(([k, v]) => (
              <div key={k} className="flex gap-2"><dt className="text-muted">{STEP_NAMES[k] ?? "Total"}</dt><dd>{v} ms</dd></div>
            ))}
          </dl>
          {trace.notes.map((n) => <p key={n} className="mt-3 text-sm text-stop">{n}</p>)}
        </div>
      )}
    </aside>
  );
}
