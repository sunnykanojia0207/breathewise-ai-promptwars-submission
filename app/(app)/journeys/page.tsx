import type { Metadata } from "next";
import { PageHeader } from "@/components/ds/page-header";
import { JourneysScreen } from "@/features/journeys/journeys-screen";
import { createTranslator } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";
import { getJourneyContext } from "@/services/journey";
import { isDataScenario, type DataScenario } from "@/services/air-quality/scenarios";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = createTranslator(await getLocale());
  return { title: t("page.journeys.title"), description: t("page.journeys.subtitle") };
}

/**
 * Journeys — one regional air reading at your departure, beside the fares you type.
 *
 * The published window, its freshness and its provenance are rendered from the
 * server snapshot, so the form's default departure cannot point at a window the
 * comparison endpoint would refuse. The comparison itself is a `POST`, because the
 * anchor depends on the departure instant and the result must never be cached.
 *
 * `?scenario=` is the same development hook the Today page uses; it is validated
 * here and is ignored in production by the scenario list's own availability.
 */
/** Development scenario hook: `?scenario=fresh|aging|stale|expired|unavailable`. */
function resolveScenario(value: string | undefined): DataScenario | undefined {
  if (process.env.NODE_ENV === "production") return undefined;
  return isDataScenario(value) ? value : undefined;
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ scenario?: string }>;
}) {
  const t = createTranslator(await getLocale());
  const params = await searchParams;
  const scenario = resolveScenario(params.scenario);

  const context = await getJourneyContext({ scenario });

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader title={t("page.journeys.title")} subtitle={t("page.journeys.subtitle")} />
      <JourneysScreen context={context} />
    </div>
  );
}
