// The signature visual: every score on one axis, with the refusal threshold drawn through it.
export type Row = { key: string; label: string; sub?: string; value: number; tone: "pass" | "stop" | "idle" };
export type Scale = { min: number; max: number; log?: boolean; ticks: number[]; format?: (n: number) => string };

export function position(v: number, { min, max, log }: Scale) {
  const f = (n: number) => (log ? Math.log10(Math.max(n, min)) : n);
  return Math.min(100, Math.max(0, ((f(v) - f(min)) / (f(max) - f(min))) * 100));
}

const TONE = { pass: "bg-pass", stop: "bg-stop", idle: "bg-muted" };

export function ScorePlot({ rows, scale, threshold, band, caption, narrow }: {
  rows: Row[]; scale: Scale; threshold?: number; band?: [number, number]; caption: string; narrow?: boolean;
}) {
  const cols = narrow ? "sm:grid-cols-[minmax(0,11rem)_1fr_3.5rem]" : "sm:grid-cols-[minmax(0,17rem)_1fr_4.5rem]";
  const fmt = scale.format ?? ((n: number) => String(n));
  return (
    <figure>
      <figcaption className="sr-only">{caption}</figcaption>
      <ul>
        {rows.map((r) => (
          <li key={r.key} className={`grid grid-cols-1 gap-x-4 sm:items-center ${cols}`}>
            <div className="min-w-0 pt-2 sm:py-1.5">
              <p className="truncate text-sm">{r.label}</p>
              {r.sub && <p className="truncate text-xs text-muted">{r.sub}</p>}
            </div>
            <div className="relative h-9 self-stretch">
              <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
              {band && <span className="absolute inset-y-0 bg-stop/15" style={{ left: `${position(band[0], scale)}%`, width: `${position(band[1], scale) - position(band[0], scale)}%` }} />}
              {threshold !== undefined && <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-text/70" style={{ left: `${position(threshold, scale)}%` }} />}
              <span title={`${r.label}: ${r.value.toFixed(4)}`}
                className={`dot absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-panel ${TONE[r.tone]}`}
                style={{ left: `${position(r.value, scale)}%` }} />
            </div>
            <p className="num hidden text-right text-sm text-muted sm:block">{r.value.toFixed(4)}</p>
          </li>
        ))}
      </ul>
      <div className={`grid grid-cols-1 gap-x-4 ${cols}`} aria-hidden="true">
        <span className="hidden sm:block" />
        <div className="num relative h-6 text-xs text-muted">
          {scale.ticks.map((t, i) => (
            <span key={t} className={`absolute top-1 ${i === 0 ? "" : i === scale.ticks.length - 1 ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: `${position(t, scale)}%` }}>{fmt(t)}</span>
          ))}
        </div>
      </div>
    </figure>
  );
}
