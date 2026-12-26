"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Stats } from "@/lib/api";

const TYPES = [["like", "Likes", "#1FA876"], ["dislike", "Dislikes", "#E4603C"], ["regenerate", "Regenerations", "#4F8FE8"]] as const;

export function Analytics() {
  const [days, setDays] = useState(14);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    api<Stats>(`/stats?days=${days}`).then((s) => { setStats(s); setError(""); }).catch((e) => setError(e.message));
  }, [days]);

  // One column per day, including empty days.
  const series = Array.from({ length: stats?.days ?? 0 }, (_, i) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - (stats!.days - 1 - i));
    const day = d.toISOString().slice(0, 10);
    const values = TYPES.map(([type]) => stats!.rows.find((r) => r.day === day && r.type === type)?.count ?? 0);
    return { day, values, total: values.reduce((a, b) => a + b, 0) };
  });
  const totals = TYPES.map((_, i) => series.reduce((sum, d) => sum + d.values[i], 0));
  const max = Math.max(1, ...series.map((d) => d.total));
  const label = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <div className="py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Feedback</h1>
          <p className="mt-1 text-muted">A dislike or a regeneration takes the old answer out of the cache.</p>
        </div>
        <label className="text-sm">Range
          <select className="field mt-1 !w-44" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[7, 14, 30].map((n) => <option key={n} value={n}>Last {n} days</option>)}
          </select>
        </label>
      </div>
      {error && <p role="alert" className="mt-4 text-stop">{error}</p>}
      {!stats && !error && <p className="pending mt-6 text-muted">Loading feedback</p>}
      {stats && (
        <>
          {!stats.persistent && <p className="mt-4 text-sm text-muted">Demo mode: these figures live in server memory and reset when it restarts. Set DATABASE_URL to keep them.</p>}
          <dl className="mt-8 grid grid-cols-2 gap-6 border-y border-line py-6 sm:grid-cols-5">
            {[["Chats stored", stats.chats], ["Cached answers", stats.cached], ...TYPES.map(([, name], i) => [name, totals[i]])].map(([name, value]) => (
              <div key={name}><dt className="text-sm text-muted">{name}</dt><dd className="num font-display text-4xl font-bold">{value}</dd></div>
            ))}
          </dl>

          {!totals.some(Boolean) ? (
            <p className="mt-10 text-muted">No feedback in this range yet. <Link href="/console" className="text-text underline">Ask a question</Link> and rate the answer.</p>
          ) : (
            <section className="mt-10" aria-labelledby="per-day">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="per-day" className="text-xl font-bold">Reactions per day</h2>
                <ul className="flex gap-4 text-sm text-muted">
                  {TYPES.map(([type, name, color]) => <li key={type} className="flex items-center gap-2"><span className="size-3 rounded-sm" style={{ background: color }} />{name}</li>)}
                </ul>
              </div>
              <p className="num mt-4 min-h-6 text-sm text-muted" aria-live="polite">
                {hover === null ? `Tallest day: ${max}` : `${label(series[hover].day)}: ${TYPES.map(([, n], i) => `${n} ${series[hover].values[i]}`).join(", ")}`}
              </p>
              <div className="flex h-56 items-end gap-0.5 border-b border-line sm:gap-1.5">
                {series.map((d, i) => (
                  <button key={d.day} aria-label={`${label(d.day)}: ${d.total} reactions`} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)} onMouseLeave={() => setHover(null)}
                    className="flex h-full min-w-0 flex-1 flex-col-reverse items-center gap-0.5 hover:bg-panel">
                    {d.values.map((v, j) => v > 0 && <span key={j} className="w-full max-w-9 rounded-t-[4px]" style={{ height: `${(v / max) * 92}%`, background: TYPES[j][2] }} />)}
                  </button>
                ))}
              </div>
              <div className="num mt-2 flex justify-between text-xs text-muted"><span>{label(series[0].day)}</span><span>{label(series[series.length - 1].day)}</span></div>
              <details className="mt-6">
                <summary className="cursor-pointer text-sm font-semibold">View as table</summary>
                <table className="num mt-3 w-full max-w-lg text-left text-sm">
                  <thead className="text-muted"><tr><th className="py-1">Day</th>{TYPES.map(([t, n]) => <th key={t} className="py-1 text-right">{n}</th>)}</tr></thead>
                  <tbody>{series.filter((d) => d.total).map((d) => <tr key={d.day} className="border-t border-line"><td className="py-1">{label(d.day)}</td>{d.values.map((v, i) => <td key={i} className="py-1 text-right">{v}</td>)}</tr>)}</tbody>
                </table>
              </details>
            </section>
          )}
        </>
      )}
    </div>
  );
}
