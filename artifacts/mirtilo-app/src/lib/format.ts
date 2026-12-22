import { format, parseISO } from "date-fns";

/** Today's date as YYYY-MM-DD in the device's local timezone (never UTC). */
export function todayISO(): string {
  return format(new Date(), "yyyy-MM-dd");
}

/** HH:mm in local time, or an em dash when missing. */
export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return format(new Date(iso), "HH:mm");
}

/**
 * dd/MM/yyyy; falls back to the raw input if it cannot be parsed.
 * Uses parseISO so a bare "YYYY-MM-DD" is read as a local date. `new Date()`
 * reads it as UTC midnight, which shows the previous day west of Greenwich.
 */
export function fmtDate(d: string): string {
  try {
    return format(parseISO(d), "dd/MM/yyyy");
  } catch {
    return d;
  }
}

/** YYYY-MM-DD for `days` days before today, in local time (DST-safe). */
export function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return format(d, "yyyy-MM-dd");
}

/**
 * Decimal hours as "3h05" (compact, default) or "3h 05m" (long).
 * Minutes are rounded and carried so 2.999h renders as 3h00, not 2h60.
 */
export function fmtHours(
  h: number | null | undefined,
  style: "compact" | "long" = "compact",
): string {
  if (h === null || h === undefined) return "—";
  const totalMinutes = Math.round(h * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = String(totalMinutes % 60).padStart(2, "0");
  return style === "long" ? `${hh}h ${mm}m` : `${hh}h${mm}`;
}

/**
 * Combine a local date (YYYY-MM-DD) and time (HH:mm) into a UTC ISO instant.
 * Times are interpreted in the device's timezone (Europe/Lisbon on the field
 * tablet); displaying with `fmtTime` converts back, so edits round-trip.
 */
export function localDateTimeToISO(date: string, time: string): string {
  return new Date(`${date}T${time}:00`).toISOString();
}
