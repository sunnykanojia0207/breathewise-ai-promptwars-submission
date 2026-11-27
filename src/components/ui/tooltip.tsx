"use client";

import { Tooltip } from "@base-ui/react/tooltip";
import type { ReactElement, ReactNode } from "react";

/**
 * Base UI tooltip (the approved primitive layer, ADR-004).
 * Used for provenance affordances where a label cannot fit inline.
 */
export function TooltipHint({
  label,
  children,
  side = "top",
}: {
  label: ReactNode;
  children: ReactElement;
  side?: "top" | "bottom" | "left" | "right";
}) {
  return (
    <Tooltip.Provider delay={150}>
      <Tooltip.Root>
        <Tooltip.Trigger render={children} />
        <Tooltip.Portal>
          <Tooltip.Positioner side={side} sideOffset={8} className="z-50">
            <Tooltip.Popup className="max-w-[16rem] rounded-[var(--radius-sm)] border border-[var(--forest-800)] bg-[var(--forest-900)] px-2.5 py-1.5 text-[0.75rem] leading-snug text-[var(--ivory-50)] shadow-[var(--shadow-overlay)]">
              {label}
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
