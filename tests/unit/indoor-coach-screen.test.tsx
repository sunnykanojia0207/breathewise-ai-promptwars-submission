/* eslint-disable @typescript-eslint/no-explicit-any -- the request body is asserted field by field. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { LocaleProvider } from "@/components/providers/locale-provider";
import { ConsentProvider } from "@/components/providers/consent-provider";
import { IndoorCoach } from "@/features/indoors/indoor-coach";
import { resetAiStatusForTests } from "@/features/ai/ai-status";
import { buildIndoorPlan, planActionIds } from "@/domain/indoor";
import { indoorBundleActions, indoorActionSlug } from "@/domain/indoor-briefing";
import { indoorInputSchema } from "@/contracts/indoor";
import { CONSENT_KEY } from "@/contracts/consent";
import { DICTIONARIES } from "@/lib/i18n";
import { notifyLocalDataChanged } from "@/lib/local-store";

/**
 * The Indoor Coach card (Phase 3.8).
 *
 * Every response below is a **mock**. What these tests protect is the gating and the
 * honesty: no request without both consents and a configured narrator, no request on
 * mount, a request body with original inputs only, and an answer whose steps are the
 * plan's own actions — with anything else dropped rather than rendered.
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
}));

const MODEL = "gemini-3.8-flash";

const INPUTS = indoorInputSchema.parse({
  kitchenExhaust: "yes",
  hasPurifier: false,
  indoorSources: ["incense", "wood-coal"],
  sensitiveMember: "yes",
  hvac: "yes",
});

const PLAN = buildIndoorPlan(INPUTS);
const SLUGS = indoorBundleActions(PLAN).map(indoorActionSlug);
const PLAN_TOTAL = planActionIds(PLAN).length;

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

const FALLBACK = {
  kind: "fallback",
  code: "AI_DISABLED",
  workflow: "indoor-coach",
  language: "en",
  reason: "The AI narrator is switched off in this build, so this is the plain-language version.",
  body: "The indoor steps below are the cited indoor actions in their fixed order.",
  limitation: "Deterministic text written by this app's own rules. No model output was used.",
  evidenceIds: [`indoor.${SLUGS[0]}`],
  generated: false,
  promptVersion: "v2",
};

function disabledEnvelope() {
  return {
    workflow: "indoor-coach",
    generated: false,
    fallbackUsed: true,
    meta: { generated: false, fallback: true, model: null, promptVersion: "v2" },
    answer: null,
    fallback: FALLBACK,
    failureCode: "AI_DISABLED",
    code: "AI_DISABLED",
    retryable: false,
    bundleId: "0".repeat(32),
    planSummary: { actionCount: SLUGS.length, bundleActions: SLUGS.length, actionIds: SLUGS },
  };
}

function generatedEnvelope() {
  return {
    workflow: "indoor-coach",
    generated: true,
    fallbackUsed: false,
    meta: { generated: true, fallback: false, model: MODEL, promptVersion: "v2" },
    answer: {
      opening: "Start with the sources you control indoors, then ventilate when the curve falls.",
      priorityOrder: [SLUGS[1], SLUGS[0]],
      steps: [
        { ruleId: SLUGS[0], sentence: "This step applies because of the answers you stored." },
        { ruleId: SLUGS[1], sentence: "This one follows in the same tier order." },
      ],
      limitation: "Guidance, not a measurement: no indoor sensor reading is used.",
      evidenceIds: [`indoor.${SLUGS[0]}`, "indoor.not-in-your-plan"],
    },
    failureCode: null,
    code: null,
    retryable: false,
    bundleId: "1".repeat(32),
    planSummary: { actionCount: SLUGS.length, bundleActions: SLUGS.length, actionIds: SLUGS },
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

function seedConsent(aiNarration: boolean, shareHouseholdContext: boolean) {
  window.localStorage.setItem(
    CONSENT_KEY,
    JSON.stringify({
      v: 1,
      savedAt: "2026-11-25T06:00:00.000Z",
      aiNarration,
      shareHouseholdContext,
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

const coach = () => screen.getByTestId("indoor-coach");

describe("indoor coach — deterministic floor", () => {
  it("renders the four lines and the cap, and posts nothing on mount", () => {
    wrap(<IndoorCoach plan={PLAN} inputs={INPUTS} />);
    expect(coach()).toHaveAttribute("data-phase", "idle");
    expect(coach()).toHaveAttribute("data-consent", "off");
    const det = screen.getByTestId("indoor-coach-det");
    expect(within(det).getAllByRole("listitem")).toHaveLength(4);
    expect(det).toHaveTextContent(DICTIONARIES.en["indoors.coach.det.limit"] ?? "");
    expect(screen.getByTestId("indoor-coach-cap")).toHaveTextContent(
      DICTIONARIES.en["indoors.coach.capped"]
        .replace("{shown}", "6")
        .replace("{total}", String(PLAN_TOTAL)),
    );
    expect(posts()).toHaveLength(0);
  });

  it("says household answers are excluded when consent is off", () => {
    wrap(<IndoorCoach plan={PLAN} inputs={INPUTS} />);
    expect(screen.getByTestId("scope-chip")).toHaveAttribute("data-household", "excluded");
  });
});

describe("indoor coach — consent gates the request", () => {
  it("shows the reason and no button for each partial consent", () => {
    for (const [narration, share] of [
      [false, false],
      [true, false],
      [false, true],
    ] as const) {
      seedConsent(narration, share);
      const view = wrap(<IndoorCoach plan={PLAN} inputs={INPUTS} />);
      expect(coach()).toHaveAttribute("data-consent", "off");
      expect(screen.getByTestId("indoor-coach-status")).toHaveTextContent(
        DICTIONARIES.en["indoors.coach.status.consentOff"],
      );
      expect(screen.queryByTestId("indoor-coach-button")).toBeNull();
      expect(posts()).toHaveLength(0);
      view.unmount();
    }
  });

  it("shows no button when both consents are on but no model is configured", () => {
    seedConsent(true, true);
    wrap(<IndoorCoach plan={PLAN} inputs={INPUTS} />);
    expect(coach()).toHaveAttribute("data-consent", "on");
    expect(coach()).toHaveAttribute("data-configured", "false");
    expect(screen.getByTestId("indoor-coach-status")).toHaveTextContent(
      DICTIONARIES.en["indoors.coach.status.notConfigured"],
    );
    expect(screen.queryByTestId("indoor-coach-button")).toBeNull();
    expect(posts()).toHaveLength(0);
  });
});

describe("indoor coach — the explicit request (mock configured narrator)", () => {
  beforeEach(() => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) =>
      String(input).includes("/api/health/ready") ? ready(true) : json(disabledEnvelope()),
    );
  });

  it("offers the disclosure and a button, and sends original inputs only", async () => {
    const user = userEvent.setup();
    seedConsent(true, true);
    wrap(<IndoorCoach plan={PLAN} inputs={INPUTS} />);

    expect(posts()).toHaveLength(0);
    // The button appears only once the readiness probe answers.
    expect(await screen.findByTestId("indoor-coach-button")).toBeInTheDocument();
    expect(screen.getByTestId("ai-disclosure")).toBeInTheDocument();
    await user.click(await screen.findByTestId("indoor-coach-button"));

    await waitFor(() => expect(posts()).toHaveLength(1));
    const body = posts()[0];
    expect(Object.keys(body).sort()).toEqual(["inputs", "language", "style"]);
    expect(Object.keys(body.inputs).sort()).toEqual([
      "hasPurifier",
      "hvac",
      "indoorSources",
      "kitchenExhaust",
      "sensitiveMember",
    ]);
    for (const forbidden of ["room", "cadr", "volume", "plan", "actions", "priorityOrder", "ach"]) {
      expect(JSON.stringify(body)).not.toContain(forbidden);
    }
    // The mocked runtime is disabled, so the exact fallback surface is what renders.
    await waitFor(() => expect(coach()).toHaveAttribute("data-phase", "failed"));
    expect(screen.getByTestId("ai-surface")).toHaveAttribute("data-ai", "fallback");
  });

  it("renders a validated answer (mocked) with the plan's titles, in the coach's order", async () => {
    const user = userEvent.setup();
    seedConsent(true, true);
    fetchMock.mockImplementation(async (input: RequestInfo | URL) =>
      String(input).includes("/api/health/ready") ? ready(true) : json(generatedEnvelope()),
    );
    wrap(<IndoorCoach plan={PLAN} inputs={INPUTS} />);
    await user.click(await screen.findByTestId("indoor-coach-button"));

    expect(await screen.findByTestId("indoor-coach-steps")).toBeInTheDocument();
    expect(coach()).toHaveAttribute("data-phase", "answered");
    const surface = screen.getByTestId("ai-surface");
    expect(surface).toHaveAttribute("data-ai", "generated");
    expect(within(surface).getByTestId("ai-badge")).toHaveTextContent(MODEL);
    const steps = within(screen.getByTestId("indoor-coach-steps")).getAllByRole("listitem");
    expect(steps).toHaveLength(2);
    // The coach's order, not the plan's: SLUGS[1] comes first in the mocked answer.
    const chips = screen.getByTestId("evidence-chips");
    expect(chips).toHaveTextContent(`indoor.${SLUGS[0]}`);
    expect(chips).not.toHaveTextContent("indoor.not-in-your-plan");
  });

  it("drops a step the local plan cannot account for", async () => {
    const user = userEvent.setup();
    seedConsent(true, true);
    const answer = generatedEnvelope();
    const withUnknown = {
      ...answer,
      answer: {
        ...answer.answer,
        priorityOrder: ["free-invent-a-purifier", SLUGS[0]],
        steps: [
          ...answer.answer.steps,
          { ruleId: "free-invent-a-purifier", sentence: "Buy a purifier you do not need." },
        ],
      },
    };
    fetchMock.mockImplementation(async (input: RequestInfo | URL) =>
      String(input).includes("/api/health/ready") ? ready(true) : json(withUnknown),
    );
    wrap(<IndoorCoach plan={PLAN} inputs={INPUTS} />);
    await user.click(await screen.findByTestId("indoor-coach-button"));

    const steps = within(await screen.findByTestId("indoor-coach-steps")).getAllByRole("listitem");
    expect(steps).toHaveLength(1);
    expect(screen.queryByText("Buy a purifier you do not need.")).toBeNull();
  });

  it("falls back on a malformed answer", async () => {
    const user = userEvent.setup();
    seedConsent(true, true);
    fetchMock.mockImplementation(async (input: RequestInfo | URL) =>
      String(input).includes("/api/health/ready")
        ? ready(true)
        : json({
            ...disabledEnvelope(),
            failureCode: "AI_INVALID_OUTPUT",
            answer: { opening: 42 },
          }),
    );
    wrap(<IndoorCoach plan={PLAN} inputs={INPUTS} />);
    await user.click(await screen.findByTestId("indoor-coach-button"));

    await waitFor(() => expect(coach()).toHaveAttribute("data-phase", "failed"));
    expect(screen.getByTestId("ai-surface")).toHaveAttribute("data-ai", "fallback");
    expect(screen.getByTestId("ai-unavailable")).toHaveTextContent("AI_INVALID_OUTPUT");
  });
});

describe("indoor coach — controls and language", () => {
  beforeEach(() => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) =>
      String(input).includes("/api/health/ready") ? ready(true) : json(disabledEnvelope()),
    );
  });

  it("stops an in-flight request and says only that", async () => {
    const user = userEvent.setup();
    seedConsent(true, true);
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/api/health/ready")) return ready(true);
      return new Promise((_, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(Object.assign(new Error("aborted"), { name: "AbortError" })),
        );
      });
    });
    wrap(<IndoorCoach plan={PLAN} inputs={INPUTS} />);
    await user.click(await screen.findByTestId("indoor-coach-button"));
    await user.click(await screen.findByTestId("indoor-coach-stop"));

    expect(await screen.findByTestId("indoor-coach-stopped")).toHaveTextContent(
      DICTIONARIES.en["indoors.coach.stopped"],
    );
    expect(coach()).toHaveAttribute("data-phase", "idle");
  });

  it("retries a retryable failure", async () => {
    const user = userEvent.setup();
    seedConsent(true, true);
    let calls = 0;
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/health/ready")) return ready(true);
      calls += 1;
      if (calls === 1) throw new Error("network down");
      return json(generatedEnvelope());
    });
    wrap(<IndoorCoach plan={PLAN} inputs={INPUTS} />);
    await user.click(await screen.findByTestId("indoor-coach-button"));

    const unavailable = await screen.findByTestId("ai-unavailable");
    await user.click(within(unavailable).getByRole("button"));
    await waitFor(() => expect(calls).toBe(2));
    expect(await screen.findByTestId("indoor-coach-steps")).toBeInTheDocument();
  });

  it("speaks Hindi, including the reason there is no button", () => {
    seedConsent(false, false);
    wrap(<IndoorCoach plan={PLAN} inputs={INPUTS} />, "hi");
    expect(coach()).toHaveTextContent(DICTIONARIES.hi["indoors.coach.title"]);
    expect(screen.getByTestId("indoor-coach-status")).toHaveTextContent(
      DICTIONARIES.hi["indoors.coach.status.consentOff"],
    );
  });
});
