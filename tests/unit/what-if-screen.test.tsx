/* eslint-disable @typescript-eslint/no-explicit-any -- the request body is asserted field by field. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { LocaleProvider } from "@/components/providers/locale-provider";
import { ConsentProvider } from "@/components/providers/consent-provider";
import {
  JourneyWhatIf,
  orderedTradeoffs,
  readWhatIfEnvelope,
  type ComparisonState,
} from "@/features/journeys/journey-what-if";
import { resetAiStatusForTests } from "@/features/ai/ai-status";
import { CONSENT_KEY } from "@/contracts/consent";
import { DICTIONARIES } from "@/lib/i18n";
import { notifyLocalDataChanged } from "@/lib/local-store";
import type { JourneyCompareOutput } from "@/contracts/journey";
import type { JourneyMeta } from "@/contracts/journey-view";

/**
 * The What-if card (Phase 3.9).
 *
 * Every response below is a **mock**. What these tests protect is the gating and the
 * honesty: no request on mount, no button without narration consent and a configured
 * narrator, original inputs only in the body, three equally weighted dimensions, and
 * a malformed answer that leaves the deterministic floor in place.
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
}));

const MODEL = "gemini-3.8-flash";

/** Test fixture, not product data: only the fields the card reads are present. */
const OUTPUT = {
  distanceKm: 4.2,
  departureAt: "2026-11-20T14:30:00+05:30",
  minutes: 30,
  durationSource: "user-provided",
  exposureScope: "journey",
  exposure: {
    state: "present",
    bandNameKey: "satisfactory",
    minutes: 30,
    bandOrdinal: 2,
    bandBasis: "CPCB 24-hour PM2.5 breakpoints",
    bandIndicative: true,
    anchor: {
      at: "2026-11-20T09:00:00.000Z",
      value: 58,
      unit: "µg/m³",
      pollutant: "pm2_5",
      localDate: "2026-11-20",
      localTime: "14:30",
      minutesFromDeparture: 15,
    },
    scope: "journey",
    formula: "The nearest published forecast point to the departure instant, never an average.",
    limitationCodes: ["regional_grid_not_station"],
  },
  modes: [
    {
      mode: "walk",
      emissions: { state: "unavailable", reason: "no_verified_factor", limitationCodes: [] },
      cost: { state: "not-modelled", currency: "INR" },
    },
    {
      mode: "bus",
      emissions: { state: "unavailable", reason: "no_verified_factor", limitationCodes: [] },
      cost: { state: "provided", currency: "INR", amountInr: 20 },
    },
  ],
  pairs: [],
  formula: "Two dimensions only, each compared where a comparison exists, never combined.",
  limitationCodes: [],
} as unknown as JourneyCompareOutput;

const META = {
  generatedAt: "2026-11-20T09:00:00.000Z",
  dataKind: "modelled",
  isDemo: true,
  demoProvenance: "synthetic",
  fixtureId: "mumbai-synthetic-2026-11-20T09Z",
  area: { id: "mumbai", label: "Mumbai", resolution: "regional model grid" },
  sources: [],
  confidence: "medium",
  provider: { id: "fixture", label: "Recorded demo fixture" },
  freshness: { state: "fresh", ageMinutes: 0, label: "fresh" },
  clock: { effectiveAt: "2026-11-20T09:00:00.000Z", mode: "fixture" },
  forecast: {
    interval: "1 h mean",
    referencePeriod: "24-hour",
    forecastPeriod: "three-hourly",
    coverage: null,
    anchorRule: "nearest published point to the departure instant",
    maxAnchorDistanceMinutes: 90,
  },
  exposureUsable: true,
} as unknown as JourneyMeta;

const PREVIOUS: ComparisonState = {
  input: {
    distanceKm: 4.2,
    minutes: 30,
    modes: ["walk", "bus"],
    departureAt: "2026-11-20T14:30:00+05:30",
    fares: { bus: 20 },
  },
  output: OUTPUT,
  meta: META,
};

const CURRENT: ComparisonState = {
  input: { ...PREVIOUS.input, departureAt: "2026-11-20T17:30:00+05:30", fares: { bus: 25 } },
  output: OUTPUT,
  meta: META,
};

function ready(configured: boolean) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      status: "ready",
      checks: { ai: { configured, model: configured ? MODEL : null } },
    }),
  } as Response;
}

function json(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

const SUMMARY = {
  sameDistance: true,
  changed: ["departureAt", "fares"],
  previous: {
    departureLocalDate: "2026-11-20",
    departureLocalTime: "14:30",
    minutes: 30,
    exposure: {
      state: "present",
      bandNameKey: "satisfactory",
      bandOrdinal: 2,
      anchorValue: 58,
      anchorUnit: "µg/m³",
      anchorLocalTime: "14:30",
      minutesFromDeparture: 15,
    },
    emissions: { state: "unavailable", reason: "no_verified_factor" },
    costs: [
      { mode: "walk", state: "not-modelled" },
      { mode: "bus", state: "provided", amountInr: 20 },
    ],
  },
  current: {
    departureLocalDate: "2026-11-20",
    departureLocalTime: "17:30",
    minutes: 30,
    exposure: {
      state: "present",
      bandNameKey: "moderate",
      bandOrdinal: 3,
      anchorValue: 71,
      anchorUnit: "µg/m³",
      anchorLocalTime: "17:30",
      minutesFromDeparture: 0,
    },
    emissions: { state: "unavailable", reason: "no_verified_factor" },
    costs: [
      { mode: "walk", state: "not-modelled" },
      { mode: "bus", state: "provided", amountInr: 25 },
    ],
  },
  forecast: {
    effectiveAt: "2026-11-20T09:00:00.000Z",
    interval: "1 h mean",
    isDemo: true,
    fixtureId: "mumbai-synthetic-2026-11-20T09Z",
  },
};

const FALLBACK = {
  kind: "fallback",
  code: "AI_DISABLED",
  workflow: "what-if",
  language: "en",
  reason: "The AI narrator is switched off in this build, so this is the plain-language version.",
  body: "Below, the three impacts stay separate: exposure opportunity, environmental emissions and household cost. An emissions comparison is not available because no verified emissions factor is used in this build.",
  limitation: "Deterministic text written by this app's own rules. No model output was used.",
  evidenceIds: ["journey.departure.a"],
  generated: false,
  promptVersion: "v2",
};

function disabledEnvelope() {
  return {
    workflow: "what-if",
    generated: false,
    fallbackUsed: true,
    meta: { generated: false, fallback: true, model: null, promptVersion: "v2" },
    answer: null,
    fallback: FALLBACK,
    failureCode: "AI_DISABLED",
    code: "AI_DISABLED",
    retryable: false,
    bundleId: "0".repeat(32),
    comparisonSummary: SUMMARY,
  };
}

function generatedEnvelope() {
  return {
    workflow: "what-if",
    generated: true,
    fallbackUsed: false,
    meta: { generated: true, fallback: false, model: MODEL, promptVersion: "v2" },
    answer: {
      headline: "The later departure sits in a higher exposure category.",
      tradeoffs: [
        {
          dimension: "cost",
          sentence: "Cost is only what you typed as a fare for each mode.",
        },
        {
          dimension: "exposure",
          sentence: "The journey-level category is higher at the later hour.",
        },
        {
          dimension: "emissions",
          sentence: "An emissions comparison is not available in this build.",
        },
      ],
      caveat: "Both journeys are read from the same regional forecast, not a measurement.",
      evidenceIds: ["journey.departure.b", "journey.cost.bus.b", "journey.invented.x"],
    },
    failureCode: null,
    code: null,
    retryable: false,
    bundleId: "1".repeat(32),
    comparisonSummary: SUMMARY,
  };
}

function wrap(children: ReactNode, locale: "en" | "hi" = "en") {
  return render(
    <LocaleProvider initialLocale={locale}>
      <ConsentProvider>{children}</ConsentProvider>
    </LocaleProvider>,
  );
}

let fetchMock: ReturnType<typeof vi.fn>;

function seedConsent(aiNarration: boolean) {
  window.localStorage.setItem(
    CONSENT_KEY,
    JSON.stringify({
      v: 1,
      savedAt: "2026-11-25T06:00:00.000Z",
      aiNarration,
      shareHouseholdContext: false,
    }),
  );
  notifyLocalDataChanged();
}

function posts(): any[] {
  return fetchMock.mock.calls
    .filter(([, init]) => (init as RequestInit | undefined)?.method === "POST")
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)));
}

beforeEach(() => {
  window.localStorage.clear();
  notifyLocalDataChanged();
  resetAiStatusForTests();
  fetchMock = vi.fn(async (input: RequestInfo | URL) =>
    String(input).includes("/api/health/ready") ? ready(false) : json(disabledEnvelope()),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const card = () => screen.getByTestId("journey-what-if");

describe("readWhatIfEnvelope", () => {
  it("accepts a validated answer and summary together", () => {
    const read = readWhatIfEnvelope(generatedEnvelope());
    expect(read.answer?.tradeoffs).toHaveLength(3);
    expect(read.summary?.current.departureLocalTime).toBe("17:30");
    expect(read.failureCode).toBeNull();
  });

  it("drops an answer whose shape is wrong and reports the failure", () => {
    const broken = generatedEnvelope();
    const read = readWhatIfEnvelope({
      ...broken,
      answer: { ...broken.answer, tradeoffs: broken.answer.tradeoffs.slice(0, 2) },
    });
    expect(read.answer).toBeNull();
    expect(read.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(read.summary).not.toBeNull();
  });

  it("drops a summary that fails its contract", () => {
    const broken = generatedEnvelope();
    const read = readWhatIfEnvelope({
      ...broken,
      comparisonSummary: {
        ...SUMMARY,
        current: { ...SUMMARY.current, emissions: { state: "zero" } },
      },
    });
    expect(read.answer).toBeNull();
    expect(read.summary).toBeNull();
  });
});

describe("orderedTradeoffs", () => {
  it("renders the three dimensions in the contract's order", () => {
    const answer = generatedEnvelope().answer as any;
    expect(orderedTradeoffs(answer).map((entry) => entry.dimension)).toEqual([
      "exposure",
      "emissions",
      "cost",
    ]);
  });
});

describe("what-if card — deterministic floor", () => {
  it("posts nothing on mount and shows the floor before any request", () => {
    seedConsent(false);
    wrap(<JourneyWhatIf previous={PREVIOUS} current={CURRENT} />);

    expect(card()).toHaveAttribute("data-phase", "idle");
    expect(card()).toHaveAttribute("data-same-distance", "true");
    expect(screen.getByTestId("journey-what-if-floor")).toHaveTextContent("14:30");
    expect(screen.getByTestId("journey-what-if-floor")).toHaveTextContent("17:30");
    expect(card()).toHaveTextContent("no verified emissions factor");
    expect(posts()).toHaveLength(0);
  });

  it("shows no button and posts nothing when narration consent is off", () => {
    seedConsent(false);
    wrap(<JourneyWhatIf previous={PREVIOUS} current={CURRENT} />);
    expect(card()).toHaveAttribute("data-consent", "off");
    expect(screen.getByTestId("journey-what-if-status")).toHaveTextContent(
      DICTIONARIES.en["journeys.whatIf.status.consentOff"],
    );
    expect(screen.queryByTestId("journey-what-if-button")).toBeNull();
    expect(posts()).toHaveLength(0);
  });

  it("shows no button when narration consent is on but no model is configured", async () => {
    seedConsent(true);
    wrap(<JourneyWhatIf previous={PREVIOUS} current={CURRENT} />);
    await waitFor(() => expect(card()).toHaveAttribute("data-configured", "false"));
    expect(screen.getByTestId("journey-what-if-status")).toHaveTextContent(
      DICTIONARIES.en["journeys.whatIf.status.notConfigured"],
    );
    expect(screen.queryByTestId("journey-what-if-button")).toBeNull();
    expect(posts()).toHaveLength(0);
  });

  it("refuses to compare two different trips and offers no button (OD-3.25)", async () => {
    seedConsent(true);
    const further: ComparisonState = {
      ...CURRENT,
      input: { ...CURRENT.input, distanceKm: 9 },
    };
    wrap(<JourneyWhatIf previous={PREVIOUS} current={further} />);
    await waitFor(() => expect(card()).toHaveAttribute("data-same-distance", "false"));
    expect(screen.getByTestId("journey-what-if-blocked")).toHaveTextContent(
      DICTIONARIES.en["journeys.whatIf.blocked.title"],
    );
    expect(screen.queryByTestId("journey-what-if-button")).toBeNull();
    expect(posts()).toHaveLength(0);
  });

  it("renders nothing at all for two identical searches", () => {
    seedConsent(false);
    const { container } = wrap(<JourneyWhatIf previous={PREVIOUS} current={PREVIOUS} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders the Hindi floor for a Hindi reader", () => {
    seedConsent(false);
    wrap(<JourneyWhatIf previous={PREVIOUS} current={CURRENT} />, "hi");
    expect(screen.getByTestId("journey-what-if-floor")).toHaveTextContent(
      DICTIONARIES.hi["journeys.whatIf.floor.emissions"].slice(0, 20),
    );
  });
});

describe("what-if card — the explicit request", () => {
  it("sends the two original inputs only, and renders the disabled fallback", async () => {
    seedConsent(true);
    fetchMock = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes("/api/health/ready") ? ready(true) : json(disabledEnvelope()),
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    wrap(<JourneyWhatIf previous={PREVIOUS} current={CURRENT} />);

    const button = await screen.findByTestId("journey-what-if-button");
    await user.click(button);
    await waitFor(() => expect(card()).toHaveAttribute("data-phase", "failed"));

    expect(posts()).toHaveLength(1);
    const body = posts()[0];
    expect(Object.keys(body).sort()).toEqual(["current", "language", "previous", "style"]);
    expect(body.previous).toEqual(PREVIOUS.input);
    expect(body.current).toEqual(CURRENT.input);
    expect(screen.getByTestId("ai-surface")).toHaveTextContent(
      DICTIONARIES.en["journeys.whatIf.floor.emissions"].slice(0, 30),
    );
  });

  it("renders exactly three equally weighted dimensions from a mocked answer", async () => {
    seedConsent(true);
    fetchMock = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes("/api/health/ready") ? ready(true) : json(generatedEnvelope()),
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    wrap(<JourneyWhatIf previous={PREVIOUS} current={CURRENT} />);

    await user.click(await screen.findByTestId("journey-what-if-button"));
    await waitFor(() => expect(card()).toHaveAttribute("data-phase", "answered"));

    const rows = within(screen.getByTestId("journey-what-if-tradeoffs")).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.getAttribute("data-dimension"))).toEqual([
      "exposure",
      "emissions",
      "cost",
    ]);
    expect(screen.getByTestId("journey-what-if-headline")).toHaveTextContent("higher exposure");

    // Chips are filtered to this bundle: an invented id renders nothing.
    const chips = screen.getByTestId("evidence-chips");
    expect(chips).toHaveTextContent("journey.cost.bus.b");
    expect(chips).not.toHaveTextContent("journey.invented.x");
  });

  it("keeps the floor and shows the failure when the answer is malformed", async () => {
    seedConsent(true);
    const broken = generatedEnvelope();
    fetchMock = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes("/api/health/ready")
        ? ready(true)
        : json({
            ...broken,
            answer: { ...broken.answer, evidenceIds: [] },
            failureCode: null,
          }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    wrap(<JourneyWhatIf previous={PREVIOUS} current={CURRENT} />);

    await user.click(await screen.findByTestId("journey-what-if-button"));
    await waitFor(() => expect(card()).toHaveAttribute("data-phase", "failed"));
    expect(screen.getByTestId("journey-what-if-floor")).toBeVisible();
    expect(screen.queryByTestId("journey-what-if-tradeoffs")).toBeNull();
  });
});
