import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Single-choice control with a thumb that slides to the chosen option.
 * Used for mode switches and tabs (Balança/Manual, Ranking/Pesagens, período).
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
  className,
  testIdPrefix,
}: {
  options: { value: T; label: ReactNode; icon?: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name for the group. */
  label: string;
  size?: "sm" | "md";
  className?: string;
  testIdPrefix?: string;
}) {
  const index = Math.max(0, options.findIndex(o => o.value === value));
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("relative grid rounded-xl bg-muted/80 p-1", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute top-1 bottom-1 left-1 rounded-lg bg-card shadow-sm ring-1 ring-border/60 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          width: `calc((100% - 0.5rem) / ${options.length})`,
          transform: `translateX(${index * 100}%)`,
        }}
      />
      {options.map(o => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            data-testid={testIdPrefix ? `${testIdPrefix}-${o.value}` : undefined}
            className={cn(
              "relative z-[1] flex items-center justify-center gap-1.5 rounded-lg px-2.5 font-bold whitespace-nowrap transition-colors duration-200",
              size === "sm" ? "h-8 text-[13px]" : "h-10 text-sm",
              on ? "text-primary" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.icon}
            <span className="truncate">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
