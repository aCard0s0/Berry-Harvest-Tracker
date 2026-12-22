import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const chipBase =
  "press shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-sm font-bold border whitespace-nowrap";
const chipOn = "bg-primary text-primary-foreground border-primary shadow-sm shadow-primary/30";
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
              <span
                className={cn(
                  "min-w-5 h-5 px-1.5 inline-flex items-center justify-center rounded-full text-[11px] font-bold tabular-nums",
                  on ? "bg-white/20" : "bg-muted text-muted-foreground",
                )}
              >
                {o.count}
              </span>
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
    <div className={cn("surface !rounded-xl p-1.5 flex flex-wrap items-center gap-1.5", className)}>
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
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1.5 text-xs text-muted-foreground" aria-live="polite">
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
