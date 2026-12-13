import { config } from "./config";
import { ApiError, call } from "./auth-api";
import type { Paged } from "./admin-api";

/** Logs come from the log-manager service (through the gateway at /logs). */
export type LogKind = "activity" | "request" | "security" | "system";
export type LogLevel = "info" | "warn" | "error";
export type LogEntry = {
  id: string;
  time: string;
  service: string;
  kind: LogKind;
  level: LogLevel;
  action: string;
  message?: string;
  orgId?: string;
  actorId?: string;
  actorName?: string;
  target?: string;
  ip?: string;
  userAgent?: string;
  requestId?: string;
  method?: string;
  path?: string;
  status?: number;
  durationMs?: number;
  meta?: Record<string, string>;
};
export type LogSummary = { total: number; byKind: Record<LogKind, number>; byLevel: Record<LogLevel, number>; people: number; services: string[] };
export type LogFilter = {
  kind?: string;
  level?: string;
  service?: string;
  status?: string;
  orgId?: string;
  actorId?: string;
  requestId?: string;
  from?: string;
  to?: string;
  search?: string;
};

const q = (o: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => v !== undefined && v !== "" && p.set(k, String(v)));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const logsApi = {
  list: (f: LogFilter & { page?: number; limit?: number; sort?: string }) => call<Paged<LogEntry>>(`/logs${q(f)}`),
  summary: (f: LogFilter) => call<LogSummary>(`/logs/summary${q(f)}`),
  get: (id: string) => call<{ entry: LogEntry }>(`/logs/${id}`),
  /** Downloads the CSV with the session cookie (a plain link can't send it cross-site). */
  export: async (f: LogFilter) => {
    let res: Response;
    try {
      res = await fetch(`${config.apiBase}/logs/export${q(f)}`, { credentials: "include" });
    } catch {
      throw new ApiError("Can't reach the server. Check your connection and try again.");
    }
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new ApiError(data.error || "Export failed. Please try again.", res.status);
    }
    const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "logs.csv";
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
