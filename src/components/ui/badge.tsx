import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * Badges carry *meaning*, never decoration: basis, demo provenance, caution.
 * Colour is always paired with a word (DESIGN.md §11).
 */
const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-2 py-0.5 text-[0.6875rem] font-semibold tracking-[0.06em] uppercase [&_svg]:size-3",
  {
    variants: {
      tone: {
        neutral:
          "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)]",
        measured:
          "border-[var(--forest-200)] bg-[var(--forest-50)] text-[var(--forest-700)] tracking-[0.04em]",
        modelled:
          "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]",
        estimated: "border-[var(--ink-200)] bg-transparent text-[var(--text-muted)]",
        ai: "border-[var(--border-ai)] bg-[var(--surface-ai)] text-[var(--teal-700)]",
        caution: "border-[var(--amber-100)] bg-[var(--surface-caution)] text-[var(--amber-700)]",
        danger: "border-[var(--clay-100)] bg-[var(--surface-danger)] text-[var(--clay-700)]",
        demo: "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)]",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export type BadgeProps = ComponentProps<"span"> & VariantProps<typeof badgeVariants>;

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
