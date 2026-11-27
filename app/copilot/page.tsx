import type { Metadata } from "next";
import { CopilotScreen } from "@/features/copilot/copilot-screen";
import type { CopilotSuggestions } from "@/features/copilot/suggested-prompts";
import { TREND_HORIZON_HOURS } from "@/contracts/community";
import { createTranslator, formatTime, type MessageKey } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";
import { getTodayResult } from "@/services/today";

export async function generateMetadata(): Promise<Metadata> {
  const t = createTranslator(await getLocale());
  return { title: t("copilot.title") };
}

export const dynamic = "force-dynamic";

/**
 * `/copilot` — deep-linkable: `?scope=today` and `?scope=community` open on that
 * data scope; any other name opens the unsupported-scope panel rather than being
 * silently rewritten to Today (OD-3.13).
 *
 * The three suggested questions are built *here*, on the server, from the same view
 * the Today screen renders: the band's translated name, the forecast peak's clock
 * time and the brief's window. They are fixed sentences with one fact interpolated —
 * not model output, and not a request. When there is no current view the facts are
 * `null` and the screen offers questions that need no number at all.
 */
export default async function CopilotPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const [{ scope }, locale] = await Promise.all([searchParams, getLocale()]);
  const t = createTranslator(locale);

  let facts: CopilotSuggestions | null = null;
  try {
    const result = await getTodayResult({});
    const view = result.view;
    if (view.currency === "current") {
      const peak = view.forecast.points.reduce(
        (highest, point) => (point.value > highest.value ? point : highest),
        view.forecast.points[0]!,
      );
      facts = {
        band: t(`band.${view.band.nameKey}` as MessageKey),
        peak: formatTime(peak.at, locale),
        hours: TREND_HORIZON_HOURS,
      };
    }
  } catch {
    facts = null;
  }

  return <CopilotScreen {...(scope ? { requestedScope: scope } : {})} facts={facts} />;
}
