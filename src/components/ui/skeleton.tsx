import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * Loading state that matches the final layout exactly. No shimmer:
 * a 1.2 s opacity pulse, disabled under reduced motion (DESIGN.md §16).
 */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-[var(--radius-sm)] bg-[var(--ivory-100)] motion-safe:animate-[bw-pulse_1.2s_ease-in-out_infinite]",
        className,
      )}
      {...props}
    />
  );
}
