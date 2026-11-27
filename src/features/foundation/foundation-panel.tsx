"use client";

import type { IllustrationName } from "@/components/art/catalog";
import { EmptyState } from "@/components/ds/empty-state";
import { useLocale } from "@/components/providers/locale-provider";

/**
 * Phase 1 boundary, stated plainly on the page: the screen is real, the data is
 * not here yet, and this build makes no provider calls (decision O-4).
 */
export function FoundationPanel({ art }: { art?: IllustrationName | undefined }) {
  const { t } = useLocale();
  return <EmptyState title={t("foundation.title")} body={t("foundation.body")} art={art} />;
}
