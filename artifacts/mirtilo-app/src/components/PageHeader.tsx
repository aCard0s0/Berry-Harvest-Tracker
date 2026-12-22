import type { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The header card that opens every page: brand-tinted icon tile, title, one
 * line of live context, the page's main actions and an optional strip below
 * (stepper, stats, date controls). Keeping it identical everywhere is what
 * tells the operator "you are on a new page, and here is what it is for".
 */
export function PageHeader({
  icon: Icon,
  title,
  subtitle,
  actions,
  aside,
  children,
  className,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  /** One line of context under the title (date, counts, next step). */
  subtitle?: ReactNode;
  /** Buttons on the right; they stay on the title row on every screen size. */
  actions?: ReactNode;
  /** Wider content beside the title on tablets and up; wraps below on phones. */
  aside?: ReactNode;
  /** Optional strip below the title row, separated by a hairline. */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("surface relative overflow-hidden", className)}>
      {/* Brand wash in the corner: decorative only. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-16 -left-10 w-56 h-40 rounded-full bg-primary/[0.07] blur-2xl"
      />
      <div className="relative flex flex-wrap items-center gap-x-3 gap-y-2.5 px-3 py-3 sm:px-4">
        <div className="flex items-center gap-3 min-w-[9rem] flex-1 basis-0">
          <span className="shrink-0 flex items-center justify-center w-11 h-11 rounded-xl text-primary-foreground bg-gradient-to-br from-[#5b55f5] to-[#2a2399] shadow-md shadow-primary/30">
            <Icon className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl leading-tight truncate">{title}</h1>
            {subtitle && <p className="text-[13px] leading-snug text-muted-foreground truncate">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
        {aside && <div className="w-full md:w-auto md:shrink-0">{aside}</div>}
      </div>
      {children && <div className="relative border-t border-border/60 px-3 py-2.5 sm:px-4">{children}</div>}
    </header>
  );
}

/** Secondary header action: soft tinted button, 40px tall. */
export const headerButtonClass =
  "press inline-flex items-center justify-center gap-2 h-10 px-3 rounded-xl text-sm font-bold whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed";
export const headerButtonSoft = `${headerButtonClass} bg-primary/10 text-primary hover:bg-primary/15`;
export const headerButtonNeutral = `${headerButtonClass} bg-muted text-foreground hover:bg-muted/70`;
export const headerButtonPrimary = `${headerButtonClass} bg-primary text-primary-foreground shadow-md shadow-primary/25 hover:shadow-lg hover:shadow-primary/30`;
export const headerIconButton =
  "press inline-flex items-center justify-center w-10 h-10 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted";
