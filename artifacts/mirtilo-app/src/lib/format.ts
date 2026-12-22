import { format } from "date-fns";

/** Today's date as YYYY-MM-DD in the device's local timezone (never UTC). */
export function todayISO(): string {
  return format(new Date(), "yyyy-MM-dd");
}

/** HH:mm in local time, or an em dash when missing. */
export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return format(new Date(iso), "HH:mm");
}

/** dd/MM/yyyy; falls back to the raw input if it cannot be parsed. */
export function fmtDate(d: string): string {
  try {
    return format(new Date(d), "dd/MM/yyyy");
  } catch {
    return d;
  }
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
