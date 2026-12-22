import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SortState } from "@/hooks/use-sort";

/**
 * Shared compact table styling. Rows are ~40px tall instead of ~64px, so a
 * tablet shows roughly half as many again without scrolling.
 */
export const tableClass = "w-full text-left border-collapse text-sm";
export const theadClass = "bg-muted/60 border-b border-border sticky top-0 z-[1]";
export const thClass =
  "px-2 sm:px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap";
export const tdClass = "px-2 sm:px-3 py-2 align-middle";
export const trClass = "border-b border-border/50 last:border-b-0 hover:bg-muted/30 transition-colors";
/** Small square icon button for row actions (still a 36px touch target). */
export const rowActionClass =
  "inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors";

type Align = "left" | "right" | "center";
const alignClass: Record<Align, string> = { left: "text-left", right: "text-right", center: "text-center" };
const justifyClass: Record<Align, string> = { left: "justify-start", right: "justify-end", center: "justify-center" };

/** Column header that sorts the table when clicked. */
export function SortTh<K extends string>({
  sortKey,
  sort,
  onSort,
  align = "left",
  className,
  children,
}: {
  sortKey: K;
  sort: SortState<K>;
  onSort: (key: K) => void;
  align?: Align;
  className?: string;
  children: ReactNode;
}) {
  const active = sort.key === sortKey;
  const Icon = !active ? ChevronsUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      className={cn(thClass, alignClass[align], "p-0", className)}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "w-full flex items-center gap-0.5 sm:gap-1 px-2 sm:px-3 py-2 uppercase tracking-wider font-bold hover:text-foreground transition-colors",
          justifyClass[align],
          active && "text-primary",
        )}
      >
        {children}
        <Icon className={cn("w-3 h-3 shrink-0", !active && "opacity-40")} aria-hidden />
      </button>
    </th>
  );
}

/** Centered message row used for empty / no-match states inside a table card. */
export function TableEmpty({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="px-6 py-10 text-center text-sm text-muted-foreground">
      {icon && <div className="mx-auto mb-2 w-10 h-10 opacity-30 [&>svg]:w-10 [&>svg]:h-10">{icon}</div>}
      {children}
    </div>
  );
}

/** Put on the worker column's <td>: takes the spare width and lets the name truncate. */
export const workerTdClass = "w-full max-w-0";

/**
 * Worker name + ID for a table row. Side by side on wide screens, stacked on
 * phones; long names truncate instead of pushing the table off-screen.
 */
export function WorkerCell({
  name,
  id,
  muted = false,
  leading,
}: {
  name: string;
  id: string;
  /** Strike through, for inactive workers. */
  muted?: boolean;
  /** Optional element before the name, e.g. a status dot. */
  leading?: ReactNode;
}) {
  return (
    <span className="flex items-center gap-2 min-w-0">
      {leading}
      <span className="min-w-0 sm:flex sm:items-baseline sm:gap-2">
        <span className={cn("block truncate font-bold", muted && "text-muted-foreground line-through")} title={name}>
          {name}
        </span>
        <span className="block shrink-0 text-[11px] sm:text-xs leading-tight text-muted-foreground font-mono">{id}</span>
      </span>
    </span>
  );
}
