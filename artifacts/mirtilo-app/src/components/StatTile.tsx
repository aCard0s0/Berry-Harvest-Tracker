import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Small labelled figure used in summary rows (ranking, timesheet, attendance). */
export function StatTile({
  label,
  value,
  highlight = false,
  icon,
  className,
}: {
  label: string;
  value: ReactNode;
  highlight?: boolean;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "surface-hover rounded-xl px-3 py-2 border",
        highlight
          ? "bg-gradient-to-br from-primary to-[#2a2399] border-transparent text-primary-foreground shadow-md shadow-primary/25"
          : "bg-card border-border/70 shadow-[var(--elev-1)]",
        className,
      )}
    >
      <p
        className={cn(
          "flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider",
          highlight ? "text-primary-foreground/80" : "text-muted-foreground",
        )}
      >
        {icon && <span className="[&>svg]:w-3.5 [&>svg]:h-3.5">{icon}</span>}
        <span className="truncate">{label}</span>
      </p>
      <p className="text-lg sm:text-xl leading-tight font-display font-bold tabular-nums">{value}</p>
    </div>
  );
}
