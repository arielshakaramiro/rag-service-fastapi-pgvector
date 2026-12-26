export type Candidate = { document_id: string; text: string; cosine: number | null; score: number; passed: boolean; used: boolean };
export type Trace = {
  decision?: "answered" | "quoted" | "refused_gate" | "refused_model" | "refused_numbers" | "cached";
  retrieval?: "vector" | "keyword";
  gate?: "rerank" | "keyword";
  threshold?: number;
  calibrated?: boolean;
  model?: string | null;
  ungrounded?: string[];
  candidates: Candidate[];
  notes: string[];
  timings_ms: Record<string, number>;
};
export type ChatResult = { response: string; chat_history_id: number; cached: boolean; sources: string[]; trace: Trace };
export type Health = { database: "pgvector" | "memory"; retrieval: "vector" | "keyword"; gate: "rerank" | "keyword"; llm: string | null; threshold: number; calibrated: boolean };
export type Knowledge = { documents: { document_id: string; chunks: number }[]; chunks: { document_id: string; chunk_text: string }[] };
export type Stats = { rows: { day: string; type: "like" | "dislike" | "regenerate"; count: number }[]; chats: number; cached: number; days: number; persistent: boolean };

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    throw new Error("The API did not respond. Check your connection and try again.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || body === null) {
    const detail = typeof body?.detail === "string" ? body.detail : `The request failed (HTTP ${res.status}).`;
    throw new Error(detail);
  }
  return body as T;
}

export const post = <T,>(path: string, data: unknown) =>
  api<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
