import {
  QUALITY_ISSUES,
  QUALITY_LABELS,
  QUALITY_SHORT,
  QUALITY_CHIP_CLASS,
  isQualityIssue,
  type QualityIssue,
} from "@/lib/quality-issues";

/** Return a copy of `set` with `value` added or removed. */
export function toggleInSet<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

/** Toggle buttons for tagging a box with quality issues. */
export function QualityChipToggles({
  selected,
  onToggle,
  testIdPrefix = "quality-chip",
}: {
  selected: Set<QualityIssue>;
  onToggle: (issue: QualityIssue) => void;
  testIdPrefix?: string;
}) {
  return (
    <>
      {QUALITY_ISSUES.map(k => {
        const on = selected.has(k);
        return (
          <button
            key={k}
            type="button"
            onClick={() => onToggle(k)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
              on
                ? `${QUALITY_CHIP_CLASS[k]} ring-2 ring-offset-1 ring-offset-background ring-current`
                : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
            }`}
            data-testid={`${testIdPrefix}-${k.toLowerCase()}`}
            aria-pressed={on}
          >
            {QUALITY_LABELS[k]}
          </button>
        );
      })}
    </>
  );
}

/** Compact one-letter badges for issues already recorded on a box. */
export function QualityBadges({
  issues,
  className = "text-[10px] px-1.5 py-0.5",
}: {
  issues: readonly string[] | null | undefined;
  className?: string;
}) {
  const known = (issues ?? []).filter(isQualityIssue);
  if (known.length === 0) return null;
  return (
    <>
      {known.map(k => (
        <span
          key={k}
          title={QUALITY_LABELS[k]}
          className={`font-bold rounded border ${className} ${QUALITY_CHIP_CLASS[k]}`}
        >
          {QUALITY_SHORT[k]}
        </span>
      ))}
    </>
  );
}
