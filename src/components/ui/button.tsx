"use client";

import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * One button primitive for the whole product (DESIGN.md §14).
 * No second button style may be invented downstream.
 */
const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap",
    "font-medium transition-[background-color,color,box-shadow] duration-[var(--motion-fast)] ease-[var(--ease-out)]",
    "disabled:pointer-events-none disabled:opacity-45",
    "[&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--action-primary-bg)] text-[var(--action-primary-fg)] hover:bg-[var(--action-primary-hover)] active:bg-[var(--action-primary-pressed)]",
        secondary:
          "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--action-secondary-fg)] hover:border-[var(--forest-300)] hover:bg-[var(--action-ghost-hover)]",
        ghost:
          "text-[var(--text-secondary)] hover:bg-[var(--action-ghost-hover)] hover:text-[var(--forest-700)]",
        ai: "bg-[var(--surface-ai)] text-[var(--teal-700)] border border-[var(--border-ai)] hover:bg-[var(--teal-100)]",
        danger:
          "bg-[var(--surface-danger)] text-[var(--clay-700)] border border-[var(--clay-100)] hover:brightness-[0.98]",
      },
      size: {
        sm: "h-8 rounded-[var(--radius-sm)] px-3 text-[0.8125rem] [&_svg]:size-4",
        md: "h-10 rounded-[var(--radius-md)] px-4 text-sm [&_svg]:size-4",
        lg: "h-12 rounded-[var(--radius-md)] px-5 text-base [&_svg]:size-[1.125rem]",
        icon: "size-10 rounded-[var(--radius-md)] [&_svg]:size-[1.125rem]",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  );
}

export { buttonVariants };
