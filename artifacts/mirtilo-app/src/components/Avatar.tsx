import { cn } from "@/lib/utils";

// Fixed, harmonious hues; a worker always gets the same one (hashed from the ID).
const TONES = [
  "bg-indigo-100 text-indigo-700",
  "bg-emerald-100 text-emerald-700",
  "bg-amber-100 text-amber-800",
  "bg-sky-100 text-sky-700",
  "bg-rose-100 text-rose-700",
  "bg-violet-100 text-violet-700",
  "bg-teal-100 text-teal-700",
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "";
  return (first + last).toUpperCase();
}

/** Initials in a tinted circle: lets the eye find a person faster than text alone. */
export function Avatar({
  name,
  id,
  className,
  muted = false,
}: {
  name: string;
  id: string;
  className?: string;
  /** Greyed out, for inactive workers. */
  muted?: boolean;
}) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return (
    <span
      aria-hidden
      className={cn(
        "shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-full text-[11px] font-bold tracking-wide select-none",
        muted ? "bg-muted text-muted-foreground" : TONES[hash % TONES.length],
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
