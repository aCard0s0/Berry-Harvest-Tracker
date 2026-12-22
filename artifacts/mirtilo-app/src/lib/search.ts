/** Lower-case and strip accents, so "joao" matches "João". */
export function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/**
 * Multi-word, accent-insensitive search. Every word typed must appear in at
 * least one of the fields, in any order: "silva w0" matches "Maria Silva" /
 * "W001". An empty query matches everything.
 */
export function matchesQuery(query: string, ...fields: Array<string | null | undefined>): boolean {
  const tokens = normalizeText(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = fields.map(f => normalizeText(f ?? ""));
  return tokens.every(token => haystack.some(field => field.includes(token)));
}

export type SortDir = "asc" | "desc";

/** Compare for sorting, keeping null/undefined last in both directions. */
export function compareValues(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
  dir: SortDir,
): number {
  const aMissing = a === null || a === undefined;
  const bMissing = b === null || b === undefined;
  if (aMissing || bMissing) return aMissing === bMissing ? 0 : aMissing ? 1 : -1;
  const result =
    typeof a === "string" && typeof b === "string"
      ? a.localeCompare(b, "pt", { numeric: true, sensitivity: "base" })
      : Number(a) - Number(b);
  return dir === "asc" ? result : -result;
}
