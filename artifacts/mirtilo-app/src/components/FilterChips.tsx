import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const chipBase =
  "shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-bold border transition-colors whitespace-nowrap";
const chipOn = "bg-primary text-primary-foreground border-primary";
const chipOff = "bg-card text-muted-foreground border-border hover:bg-muted/60 hover:text-foreground";

/** Single-choice filter rendered as a compact row of chips, with optional counts. */
export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  testIdPrefix = "filter",
}: {
  options: { value: T; label: ReactNode; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name for the group. */
  label: string;
  className?: string;
  testIdPrefix?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("no-scrollbar flex gap-1.5 overflow-x-auto", className)}>
      {options.map(o => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(chipBase, on ? chipOn : chipOff)}
            data-testid={`${testIdPrefix}-${o.value}`}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={cn("text-xs font-semibold tabular-nums", on ? "opacity-80" : "opacity-60")}>{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** On/off filter chip (e.g. "Só com ocorrências"). */
export function ToggleChip({
  pressed,
  onChange,
  children,
  testId,
}: {
  pressed: boolean;
  onChange: (pressed: boolean) => void;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onChange(!pressed)}
      className={cn(chipBase, pressed ? "bg-primary/10 text-primary border-primary/40" : chipOff)}
      data-testid={testId}
    >
      {children}
    </button>
  );
}

/** Thin bar that holds a page's search box and filter chips. */
export function FilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("bg-card border border-border rounded-xl p-2 flex flex-wrap items-center gap-2", className)}>
      {children}
    </div>
  );
}

/** "12 de 40 · Limpar filtros" line shown under a filter bar. */
export function FilterSummary({
  shown,
  total,
  noun,
  onClear,
  children,
}: {
  shown: number;
  total: number;
  /** [singular, plural], e.g. ["pesagem", "pesagens"]. */
  noun: [string, string];
  /** Shown only while a filter is narrowing the list. */
  onClear?: () => void;
  children?: ReactNode;
}) {
  const filtered = shown !== total;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-muted-foreground" aria-live="polite">
      <span>
        <strong className="text-foreground tabular-nums">{shown}</strong>
        {filtered && <> de <span className="tabular-nums">{total}</span></>} {shown === 1 && !filtered ? noun[0] : noun[1]}
      </span>
      {children}
      {filtered && onClear && (
        <button type="button" onClick={onClear} className="font-bold text-primary hover:underline" data-testid="button-clear-filters">
          Limpar filtros
        </button>
      )}
    </p>
  );
}
