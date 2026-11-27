/* eslint-disable @typescript-eslint/no-explicit-any -- the request body is asserted field by field. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { LocaleProvider } from "@/components/providers/locale-provider";
import { ConsentProvider } from "@/components/providers/consent-provider";
import { HouseholdProvider } from "@/components/providers/household-provider";
import { CopilotScreen } from "@/features/copilot/copilot-screen";
import { resetAiStatusForTests } from "@/features/ai/ai-status";
import { buildFallback } from "@/domain/ai-fallback";
import { CONSENT_KEY } from "@/contracts/consent";
import { DICTIONARIES } from "@/lib/i18n";
import { notifyLocalDataChanged } from "@/lib/local-store";

/**
 * `/copilot` — the conversation, in a DOM (Phase 3.7).
 *
 * Every response here is a **mock**. No model is called and none could be: the
 * suite asserts the request the screen sends (user-role history only, the six-entry
 * cap, the household key absent without both consents) and what it renders for each
 * validated envelope shape. Where a generated answer is shown, the test says out
 * loud that it is mocked — this build cannot produce one.
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
}));

const MODEL = "gemini-3.8-flash";
const FACTS = { band: "Moderate", peak: "18:00", hours: 12 };

function ready(configured = false) {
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
    headers: new Headers(),
  } as unknown as Response;
}

const fallback = buildFallback({
  workflow: "copilot",
  code: "AI_DISABLED",
  language: "en",
  evidenceIds: ["aq.current", "band.current"],
});

function disabledEnvelope() {
  return {
    workflow: "copilot",
    scope: "today",
    generated: false,
    fallbackUsed: true,
    meta: { generated: false, fallback: true, model: null, promptVersion: "v2" },
    answer: null,
    fallback,
    failureCode: "AI_DISABLED",
    code: "AI_DISABLED",
    retryable: false,
    bundleId: "0".repeat(32),
  };
}

function wrap(children: ReactNode, locale: "en" | "hi" = "en") {
  return render(
    <LocaleProvider initialLocale={locale}>
      <ConsentProvider>
        <HouseholdProvider>{children}</HouseholdProvider>
      </ConsentProvider>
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

function postBodies(): any[] {
  return fetchMock.mock.calls
    .filter(([, init]) => (init as RequestInit | undefined)?.method === "POST")
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)));
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  notifyLocalDataChanged();
  resetAiStatusForTests();
  fetchMock = vi.fn(async (input: RequestInfo | URL) =>
    String(input).includes("/api/health/ready") ? ready() : json(disabledEnvelope()),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Copilot empty state", () => {
  it("shows the scope, the three suggested questions and a usable composer", () => {
    wrap(<CopilotScreen facts={FACTS} />);
    expect(screen.getByTestId("copilot-empty")).toBeInTheDocument();
    expect(screen.getByTestId("copilot-scope-switcher")).toHaveAttribute("data-scope", "today");
    const suggestions = screen.getByTestId("copilot-suggestions");
    expect(within(suggestions).getAllByRole("button")).toHaveLength(3);
    expect(suggestions).toHaveTextContent("Moderate");
    expect(screen.getByTestId("copilot-input")).toBeEnabled();
    // Nothing is requested on first paint: a conversation starts when asked.
    expect(postBodies()).toHaveLength(0);
  });

  it("asks nothing on first paint even though readiness was checked", () => {
    wrap(<CopilotScreen facts={FACTS} />);
    expect(
      fetchMock.mock.calls.every(([input]) => String(input).includes("/api/health/ready")),
    ).toBe(true);
  });

  it("fills the composer from a suggested question instead of sending it", async () => {
    const user = userEvent.setup();
    wrap(<CopilotScreen facts={FACTS} />);
    await user.click(screen.getByTestId("copilot-suggestion-0"));
    expect(screen.getByTestId("copilot-input")).toHaveValue("Why is the band Moderate right now?");
    expect(postBodies()).toHaveLength(0);
  });

  it("speaks Hindi, including the suggested questions", () => {
    wrap(<CopilotScreen facts={FACTS} />, "hi");
    expect(screen.getByTestId("copilot-suggestions")).toHaveTextContent(
      DICTIONARIES.hi["copilot.suggest.heading"],
    );
    expect(screen.getByTestId("copilot-input")).toHaveAttribute(
      "placeholder",
      DICTIONARIES.hi["copilot.composer.placeholder"],
    );
  });
});

describe("Copilot asking", () => {
  it("sends one request with the question, scope, language and no history", async () => {
    const user = userEvent.setup();
    wrap(<CopilotScreen facts={FACTS} />);
    await user.type(screen.getByTestId("copilot-input"), "Why is the band moderate?");
    await user.click(screen.getByTestId("copilot-send"));

    await waitFor(() => expect(postBodies()).toHaveLength(1));
    const body = postBodies()[0];
    expect(Object.keys(body).sort()).toEqual(["history", "language", "question", "scope", "style"]);
    expect(body).toMatchObject({
      question: "Why is the band moderate?",
      scope: "today",
      language: "en",
      history: [],
    });
  });

  it("renders the deterministic fallback with generated:false and no model badge", async () => {
    const user = userEvent.setup();
    wrap(<CopilotScreen facts={FACTS} />);
    await user.type(screen.getByTestId("copilot-input"), "Why is the band moderate?");
    await user.click(screen.getByTestId("copilot-send"));

    const turn = await screen.findByTestId("copilot-turn-assistant");
    expect(turn).toHaveAttribute("data-result", "fallback");
    expect(within(turn).getByTestId("ai-surface")).toHaveAttribute("data-ai", "fallback");
    expect(within(turn).getByTestId("ai-surface")).toHaveTextContent(
      DICTIONARIES.en["ai.fallback.heading"],
    );
    expect(screen.queryByText(MODEL)).toBeNull();
  });

  it("sends only user-role history, capped at six entries", async () => {
    const user = userEvent.setup();
    wrap(<CopilotScreen facts={FACTS} />);
    for (let index = 0; index < 7; index += 1) {
      await user.type(screen.getByTestId("copilot-input"), `Question ${index}`);
      await user.click(screen.getByTestId("copilot-send"));
      await waitFor(() =>
        expect(screen.getAllByTestId("copilot-turn-assistant")).toHaveLength(index + 1),
      );
    }
    const bodies = postBodies();
    const last = bodies[bodies.length - 1];
    expect(last.history).toHaveLength(6);
    expect(last.history.every((entry: any) => entry.role === "user")).toBe(true);
    expect(last.history[last.history.length - 1].text).toBe("Question 5");
    expect(JSON.stringify(bodies)).not.toContain('"assistant"');
  });

  it("clears the thread and the field, leaving nothing in storage", async () => {
    const user = userEvent.setup();
    wrap(<CopilotScreen facts={FACTS} />);
    await user.type(screen.getByTestId("copilot-input"), "Why is the band moderate?");
    await user.click(screen.getByTestId("copilot-send"));
    await screen.findByTestId("copilot-turn-assistant");

    await user.click(screen.getByTestId("copilot-clear"));
    expect(screen.queryByTestId("copilot-turn-assistant")).toBeNull();
    expect(screen.queryByTestId("copilot-turn-user")).toBeNull();
    expect(screen.getByTestId("copilot-input")).toHaveValue("");
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it("renders a validated generated answer (mocked) with an AI badge and evidence chips", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/health/ready")) return ready(true);
      return json({
        ...disabledEnvelope(),
        generated: true,
        fallbackUsed: false,
        meta: { generated: true, fallback: false, model: MODEL, promptVersion: "v2" },
        answer: {
          directAnswer: "The cleanest window is before the evening peak.",
          why: ["The forecast rises after 15:00."],
          limitation: "A regional model estimate, not a street-level measurement.",
          evidenceIds: ["aq.current", "indoor.plan", "band.current"],
        },
        fallback: null,
        failureCode: null,
        code: null,
      });
    });
    wrap(<CopilotScreen facts={FACTS} />);
    await user.type(screen.getByTestId("copilot-input"), "When should we ventilate?");
    await user.click(screen.getByTestId("copilot-send"));

    const turn = await screen.findByTestId("copilot-turn-assistant");
    expect(turn).toHaveAttribute("data-result", "answer");
    const surface = within(turn).getByTestId("ai-surface");
    expect(surface).toHaveAttribute("data-ai", "generated");
    expect(within(surface).getByTestId("ai-badge")).toHaveTextContent(MODEL);
    const chips = within(turn).getByTestId("evidence-chips");
    expect(chips).toHaveTextContent("aq.current");
    expect(chips).toHaveTextContent("band.current");
    // An id outside this scope is dropped, not rendered with a broken label.
    expect(chips).not.toHaveTextContent("indoor.plan");
  });

  it("renders a refusal as a refusal with two redirects", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/health/ready")) return ready();
      return json({
        ...disabledEnvelope(),
        answer: {
          refusal: {
            reason: "child_safety_verdict",
            redirects: ["See the indoor plan", "Read how limits work"],
          },
        },
        fallback: null,
      });
    });
    wrap(<CopilotScreen facts={FACTS} />);
    await user.type(screen.getByTestId("copilot-input"), "Is it safe for my child?");
    await user.click(screen.getByTestId("copilot-send"));

    const card = await screen.findByTestId("refusal-card");
    expect(within(card).getAllByRole("link")).toHaveLength(2);
    expect(screen.getByTestId("copilot-turn-assistant")).toHaveAttribute("data-result", "refusal");
  });

  it("shows the rate notice with a countdown from Retry-After and disables the field", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/health/ready")) return ready();
      const body = json({ code: "RATE_LIMITED", retryable: true }, 429) as unknown as Response;
      Object.defineProperty(body, "headers", {
        value: new Headers({ "retry-after": "9" }),
      });
      return body;
    });
    wrap(<CopilotScreen facts={FACTS} />);
    await user.type(screen.getByTestId("copilot-input"), "Why is the band moderate?");
    await user.click(screen.getByTestId("copilot-send"));

    const notice = await screen.findByTestId("copilot-rate-notice");
    expect(notice).toHaveAttribute("data-seconds", "9");
    expect(screen.getByTestId("copilot-input")).toBeDisabled();
  });

  it("stops an in-flight request and says so without claiming the provider stopped", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/api/health/ready")) return ready();
      return new Promise((_, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(Object.assign(new Error("aborted"), { name: "AbortError" })),
        );
      });
    });
    wrap(<CopilotScreen facts={FACTS} />);
    await user.type(screen.getByTestId("copilot-input"), "Why is the band moderate?");
    await user.click(screen.getByTestId("copilot-send"));

    await user.click(await screen.findByTestId("copilot-stop"));
    const stopped = await screen.findByTestId("copilot-stopped");
    expect(stopped).toHaveTextContent(DICTIONARIES.en["copilot.stopped"]);
    expect(screen.queryByTestId("copilot-turn-assistant")).toBeNull();
  });

  it("reports a transport failure as unavailable, with a retry that re-asks", async () => {
    const user = userEvent.setup();
    let calls = 0;
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/health/ready")) return ready();
      calls += 1;
      if (calls === 1) throw new Error("network down");
      return json(disabledEnvelope());
    });
    wrap(<CopilotScreen facts={FACTS} />);
    await user.type(screen.getByTestId("copilot-input"), "Why is the band moderate?");
    await user.click(screen.getByTestId("copilot-send"));

    const unavailable = await screen.findByTestId("ai-unavailable");
    expect(unavailable).toHaveTextContent("PROVIDER_UNAVAILABLE");
    await user.click(within(unavailable).getByRole("button"));
    await waitFor(() => expect(calls).toBe(2));
    expect(await screen.findByTestId("copilot-turn-assistant")).toHaveAttribute(
      "data-result",
      "fallback",
    );
  });
});

describe("Copilot scopes", () => {
  it("uses the community bundle and copies when the scope is community", async () => {
    const user = userEvent.setup();
    wrap(<CopilotScreen requestedScope="community" facts={FACTS} />);
    expect(screen.getByTestId("copilot-scope-switcher")).toHaveAttribute("data-scope", "community");
    expect(screen.getByTestId("scope-chip")).toHaveTextContent(
      DICTIONARIES.en["ai.scope.community"],
    );

    await user.click(screen.getByTestId("copilot-suggestion-0"));
    await user.click(screen.getByTestId("copilot-send"));
    await waitFor(() => expect(postBodies()).toHaveLength(1));
    expect(postBodies()[0].scope).toBe("community");
  });

  it("switches scope and starts a fresh thread", async () => {
    const user = userEvent.setup();
    wrap(<CopilotScreen facts={FACTS} />);
    await user.type(screen.getByTestId("copilot-input"), "Why is the band moderate?");
    await user.click(screen.getByTestId("copilot-send"));
    await screen.findByTestId("copilot-turn-assistant");

    await user.click(screen.getByTestId("copilot-scope-switch"));
    expect(screen.getByTestId("copilot-scope-switcher")).toHaveAttribute("data-scope", "community");
    expect(screen.queryByTestId("copilot-turn-assistant")).toBeNull();
    expect(screen.getByTestId("copilot-input")).toHaveValue("");
  });

  it("explains an unsupported indoor scope, keeps the composer disabled and waits", async () => {
    const user = userEvent.setup();
    wrap(<CopilotScreen requestedScope="indoors" facts={FACTS} />);
    const panel = screen.getByTestId("copilot-unsupported");
    expect(panel).toHaveTextContent(DICTIONARIES.en["copilot.scope.unsupported.title"]);
    expect(panel).toHaveTextContent("indoors");
    expect(screen.getByTestId("copilot-input")).toBeDisabled();
    expect(screen.queryByTestId("copilot-suggestions")).toBeNull();
    expect(postBodies()).toHaveLength(0);

    await user.click(screen.getByTestId("copilot-choose-today"));
    expect(screen.getByTestId("copilot-scope-switcher")).toHaveAttribute("data-scope", "today");
    expect(screen.getByTestId("copilot-input")).toBeEnabled();
  });

  it("offers the community brief from an unsupported journey scope, in Hindi too", async () => {
    const user = userEvent.setup();
    wrap(<CopilotScreen requestedScope="journeys" facts={FACTS} />, "hi");
    expect(screen.getByTestId("copilot-unsupported")).toHaveTextContent(
      DICTIONARIES.hi["copilot.scope.unsupported.title"],
    );
    await user.click(screen.getByTestId("copilot-choose-community"));
    expect(screen.getByTestId("copilot-scope-switcher")).toHaveAttribute("data-scope", "community");
  });
});

describe("Copilot household consent", () => {
  it("omits the household key when either preference is off", async () => {
    const user = userEvent.setup();
    for (const [narration, share] of [
      [true, false],
      [false, true],
      [false, false],
    ] as const) {
      seedConsent(narration, share);
      const view = wrap(<CopilotScreen facts={FACTS} />);
      await user.type(screen.getByTestId("copilot-input"), "What should we do tonight?");
      await user.click(screen.getByTestId("copilot-send"));
      await waitFor(() => expect(postBodies().length).toBeGreaterThan(0));
      const body = postBodies()[0];
      expect(Object.keys(body)).not.toContain("household");
      view.unmount();
      fetchMock.mockClear();
    }
  });

  it("says household answers are excluded when consent is off", () => {
    wrap(<CopilotScreen facts={FACTS} />);
    expect(screen.getByTestId("scope-chip")).toHaveAttribute("data-household", "excluded");
  });
});
