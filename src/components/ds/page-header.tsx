import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** One page header composition for every route (DESIGN.md §12). */
export function PageHeader({
  title,
  subtitle,
  actions,
  className,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn("flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between", className)}
    >
      <div className="space-y-1.5">
        <h1 className="t-h1 text-[var(--text-primary)]">{title}</h1>
        {subtitle ? (
          <p className="t-body-lg max-w-[68ch] text-[var(--text-secondary)]">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}
