"use client";

import { Leaf } from "lucide-react";
import { Illustration } from "@/components/art/illustration";
import type { IllustrationName } from "@/components/art/catalog";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/cn";

/** Empty is not an error and never uses error colour (DESIGN.md §16). */
export function EmptyState({
  title,
  body,
  action,
  art,
  className,
}: {
  title?: string;
  body: string;
  action?: React.ReactNode;
  /** Decorative only: a placeholder page should still feel like the product. */
  art?: IllustrationName | undefined;
  className?: string;
}) {
  const { t } = useLocale();
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-3 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6",
        className,
      )}
    >
      {art ? (
        <Illustration name={art} className="mb-1 -ml-1 w-[220px] max-w-full" />
      ) : (
        <Leaf aria-hidden="true" className="size-5 text-[var(--forest-400)]" strokeWidth={1.75} />
      )}
      <p className="t-h3 text-[var(--text-primary)]">{title ?? t("state.emptyTitle")}</p>
      <p className="t-sm max-w-[60ch] text-[var(--text-secondary)]">{body}</p>
      {action}
    </div>
  );
}
