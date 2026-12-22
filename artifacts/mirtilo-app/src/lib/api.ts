import { useQuery, keepPreviousData } from "@tanstack/react-query";
import type { QualityIssue } from "@/lib/quality-issues";

/**
 * Endpoints that are not (yet) in the OpenAPI spec, so they have no generated
 * hook. Everything else should use `@workspace/api-client-react`.
 */

const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

/** Absolute URL for an API path, honouring VITE_API_URL when set. */
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), {
    ...init,
    headers: init?.body
      ? { "Content-Type": "application/json", ...init.headers }
      : init?.headers,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ApiRequestError(body?.error ?? `HTTP ${res.status}`, res.status);
  }
  return (await res.json()) as T;
}

/** Server error message from either the generated client or `request`. */
export function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiRequestError) return err.message;
  const data = (err as { data?: { error?: unknown } } | null)?.data;
  return typeof data?.error === "string" ? data.error : fallback;
}

// ── GET /api/reports/range ──────────────────────────────────────────────────

export type RangeReportWorker = {
  workerId: string;
  workerName: string;
  totalCaixas: number;
  totalKg: number;
  mediaGrPorCaixa: number;
  hoursWorked: number | null;
  kgPorHora: number | null;
  caixasPorHora: number;
  totalIssues: number;
  issuesByType: Record<QualityIssue, number>;
};

export type RangeReport = {
  from: string;
  to: string;
  workers: RangeReportWorker[];
  totalRecords: number;
  totalKg: number;
  totalHours: number;
};

export type DayPeriod = "all" | "morning" | "afternoon";

const PERIOD_HOURS: Record<DayPeriod, { fromHour: string; toHour: string } | null> = {
  all: null,
  morning: { fromHour: "00", toHour: "13" },
  afternoon: { fromHour: "14", toHour: "23" },
};

export function useRangeReport(from: string, to: string, period: DayPeriod = "all") {
  return useQuery({
    queryKey: ["/api/reports/range", { from, to, period }],
    queryFn: () => {
      const params = new URLSearchParams({ from, to, ...(PERIOD_HOURS[period] ?? {}) });
      return request<RangeReport>(`/api/reports/range?${params}`);
    },
    enabled: !!from && !!to,
    placeholderData: keepPreviousData,
  });
}

// ── POST /api/attendance/shift/bulk-update ──────────────────────────────────

export function bulkUpdateShifts(body: {
  shiftIds: number[];
  date: string;
  checkInAt?: string;
  checkOutAt?: string;
}): Promise<unknown> {
  return request("/api/attendance/shift/bulk-update", {
    method: "POST",
    body: JSON.stringify(body),
  });
}
