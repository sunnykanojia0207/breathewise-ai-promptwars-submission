import { Suspense } from "react";
import { TodayMasthead } from "@/features/today/today-masthead";
import { createTranslator, type MessageKey } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";
import { getTodayResult, SnapshotUnavailableError } from "@/services/today";
import { briefingFactsId } from "@/services/ai/briefing";
import type { TodayView } from "@/domain/today";
import type { AirQualitySnapshot, DataMode } from "@/services/air-quality/snapshot";
import { isDataScenario, type DataScenario } from "@/services/air-quality/scenarios";
import { TodayDashboard } from "@/features/today/today-dashboard";
import { TodayError, TodaySkeleton, TodayUnavailable } from "@/features/today/today-states";

/**
 * Today — the walking skeleton.
 *
 * Data path: fixture provider (validated observation) → snapshot (freshness vs a
 * clock) → pure view model → client presentation. The page owns the states so the
 * dashboard components never have to guess what to do when the observation is
 * missing, broken or too old.
 *
 * It computes no freshness itself: `getTodayResult` does, on every request, for
 * both the page and the API.
 */
type PageState = "loading" | "error";

function resolvePageState(value: string | undefined): PageState | undefined {
  if (process.env.NODE_ENV === "production") return undefined;
  return value === "loading" || value === "error" ? value : undefined;
}

/** Development scenario hook: `?state=fresh|aging|stale|expired|unavailable`. */
function resolveScenario(value: string | undefined): DataScenario | undefined {
  if (process.env.NODE_ENV === "production") return undefined;
  return isDataScenario(value) ? value : undefined;
}

/** Greeting is a time-of-day fact, resolved once on the server (no client clock). */
function greetingFor(hour: number): MessageKey {
  if (hour < 12) return "today.masthead.greeting.morning";
  if (hour < 17) return "today.masthead.greeting.afternoon";
  return "today.masthead.greeting.evening";
}

function reasonFromSnapshot(snapshot: AirQualitySnapshot) {
  const failure = snapshot.failure?.reason ?? "provider_unavailable";
  return failure === "no_observation" ? "no_observation" : "source_unavailable";
}

async function TodayData({ scenario }: { scenario?: DataScenario | undefined }) {
  let view: TodayView | null = null;
  let unavailable: AirQualitySnapshot | null = null;
  let dataMode: DataMode | undefined;
  let detail: string | undefined;

  try {
    const result = await getTodayResult({ scenario });
    view = result.view;
    dataMode = result.snapshot.dataMode;
  } catch (error) {
    if (error instanceof SnapshotUnavailableError) unavailable = error.snapshot;
    else detail = error instanceof Error ? error.message : "Unknown fixture error";
  }

  if (unavailable) {
    return (
      <TodayUnavailable
        reason={reasonFromSnapshot(unavailable)}
        providerLabel={unavailable.provider.label}
        freshness={unavailable.freshness}
        provenance={unavailable.demoProvenance ?? undefined}
      />
    );
  }

  if (!view) return <TodayError detail={detail} />;
  return (
    <TodayDashboard
      view={view}
      dataMode={dataMode}
      factsId={view.currency === "current" ? briefingFactsId(view) : null}
    />
  );
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const [locale, params] = await Promise.all([getLocale(), searchParams]);
  const t = createTranslator(locale);
  const pageState = resolvePageState(params.state);
  const scenario = resolveScenario(params.state);
  const now = new Date();
  const dateLabel = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);

  return (
    <div className="space-y-6 sm:space-y-8">
      <TodayMasthead
        greeting={t(greetingFor(now.getHours()))}
        dateLabel={dateLabel}
        areaLabel={t("today.masthead.area")}
        subtitle={t("page.today.subtitle")}
        devScenario={scenario ?? null}
      />

      {pageState === "error" ? (
        <TodayError detail="Forced by ?state=error (development only)" />
      ) : pageState === "loading" ? (
        <TodaySkeleton label={t("today.loading.label")} />
      ) : (
        <Suspense fallback={<TodaySkeleton label={t("today.loading.label")} />}>
          <TodayData scenario={scenario} />
        </Suspense>
      )}
    </div>
  );
}
