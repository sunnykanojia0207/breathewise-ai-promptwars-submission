import { Illustration } from "@/components/art/illustration";

/**
 * The screen's first impression: who we are talking to, on what day, in which
 * city — with the Mumbai horizon as the one piece of atmosphere on the page.
 *
 * The skyline is decorative and bottom-anchored, so it crops gracefully from a
 * 360 px phone (a short strip under the greeting) to a 1440 px desktop (a wide
 * band behind the right half of the header).
 */
export function TodayMasthead({
  greeting,
  dateLabel,
  areaLabel,
  subtitle,
  devScenario = null,
}: {
  greeting: string;
  dateLabel: string;
  areaLabel: string;
  subtitle: string;
  /** Development-only `?state=` scenario; `null` in production and on a normal visit. */
  devScenario?: string | null;
}) {
  return (
    <header
      data-testid="today-masthead"
      className="relative isolate overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7"
    >
      <div className="relative z-10 sm:max-w-[54%] lg:max-w-[52%]">
        <p className="t-micro flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--text-muted)]">
          <span>{dateLabel}</span>
          <span aria-hidden="true" className="text-[var(--ink-300)]">
            ·
          </span>
          <span>{areaLabel}</span>
          {devScenario ? (
            <span
              data-testid="dev-scenario-badge"
              className="rounded-[var(--radius-pill)] border border-[var(--border-strong)] px-2 py-0.5 text-[0.625rem] tracking-[0.08em] text-[var(--text-secondary)]"
            >
              {`dev · ${devScenario}`}
            </span>
          ) : null}
        </p>
        <h1 className="t-display mt-2 text-balance text-[var(--text-primary)]">{greeting}</h1>
        <p className="t-body mt-2 max-w-[46ch] text-[var(--text-secondary)]">{subtitle}</p>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none relative mt-4 h-14 w-full sm:absolute sm:inset-y-0 sm:right-0 sm:mt-0 sm:h-auto sm:w-[44%] sm:overflow-hidden"
      >
        <Illustration
          name="mumbai-skyline"
          priority
          className="absolute inset-x-0 bottom-0 h-full w-full object-cover object-[62%_100%] sm:object-[70%_100%]"
        />
        <div className="absolute inset-y-0 left-0 hidden w-24 bg-gradient-to-r from-[var(--bg-surface)] to-transparent sm:block" />
        <div className="absolute inset-x-0 bottom-0 h-px bg-[var(--forest-100)] sm:hidden" />
      </div>
    </header>
  );
}
