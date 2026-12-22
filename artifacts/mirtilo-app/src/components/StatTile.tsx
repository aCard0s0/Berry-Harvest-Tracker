/** Small labelled figure used in summary rows (ranking, timesheet). */
export function StatTile({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className={`rounded-xl p-3 border ${highlight ? "bg-primary/5 border-primary/30" : "bg-card border-border"}`}>
      <p className={`text-[10px] font-bold uppercase tracking-wider mb-0.5 ${highlight ? "text-primary/80" : "text-muted-foreground"}`}>
        {label}
      </p>
      <p className={`text-lg sm:text-xl font-display font-bold ${highlight ? "text-primary" : "text-foreground"}`}>{value}</p>
    </div>
  );
}
