import type { Metadata } from "next";
import { CommunityScreen } from "@/features/community/community-screen";
import { createTranslator } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";
import { getCommunityBrief } from "@/services/community";
import { isDataScenario, type DataScenario } from "@/services/air-quality/scenarios";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = createTranslator(await getLocale());
  return { title: t("page.community.title"), description: t("page.community.subtitle") };
}

/**
 * Community — one regional brief, one action library, no feed.
 *
 * The page calls the same service `/api/community/brief` projects, so the screen
 * and the JSON cannot disagree about the coverage facts, the trend window or the
 * freshness. The forecast chart is the shared `ForecastChart` reading the same
 * `TodayView` Today renders; there is no second forecast pipeline.
 *
 * `?scenario=` is the development hook the other screens use. It is compiled out
 * in production and validated here, so a scenario cannot fabricate a value.
 */
function resolveScenario(value: string | undefined): DataScenario | undefined {
  if (process.env.NODE_ENV === "production") return undefined;
  return isDataScenario(value) ? value : undefined;
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ scenario?: string }>;
}) {
  const params = await searchParams;
  const scenario = resolveScenario(params.scenario);
  const result = await getCommunityBrief({ scenario });

  return <CommunityScreen brief={result.brief} meta={result.meta} view={result.view} />;
}
