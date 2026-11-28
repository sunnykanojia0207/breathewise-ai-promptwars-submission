import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { LocaleProvider } from "@/components/providers/locale-provider";
import { ConsentProvider } from "@/components/providers/consent-provider";
import { AiBadge } from "@/features/ai/ai-badge";
import { AiSurface } from "@/features/ai/ai-surface";
import { AiDisclosure } from "@/features/ai/ai-disclosure";
import { FallbackAnswer } from "@/features/ai/fallback-answer";
import { EvidenceChips, usableEvidenceIds } from "@/features/ai/evidence-chips";
import { ScopeChip } from "@/features/ai/scope-chip";
import { RefusalCard, REFUSAL_REDIRECTS } from "@/features/ai/refusal-card";
import { AiUnavailable } from "@/features/ai/ai-unavailable";
import { AiConsent } from "@/features/settings/ai-consent";
import { AiPreview } from "@/features/ai/ai-preview";
import { AiMethodology } from "@/features/methodology/ai-methodology";
import { resetAiStatusForTests } from "@/features/ai/ai-status";
import { buildFallback } from "@/domain/ai-fallback";
import { CONSENT_KEY } from "@/contracts/consent";
import { REFUSAL_REASONS } from "@/contracts/ai/shared";
import { DICTIONARIES } from "@/lib/i18n";
import { notifyLocalDataChanged } from "@/lib/local-store";

/**
 * Phase 3.5 trust surfaces.
 *
 * These tests exist to keep four claims true in the UI layer:
 *  1. generated text cannot render without a visible label;
 *  2. a fallback cannot look like generated text (and vice versa);
 *  3. evidence chips cannot show an id the answer was not given;
 *  4. a preference cannot be mistaken for a runtime activation.
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
}));

const MODEL = "gemini-3.8-flash";

const fallback = buildFallback({
  workflow: "copilot",
  code: "AI_DISABLED",
  language: "en",
  evidenceIds: ["aq.current", "rule.ventilate_before_peak"],
});

function ready(configured: boolean, model: string | null = configured ? MODEL : null) {
  return {
    ok: true,
    json: async () => ({ status: "ready", checks: { ai: { configured, model } } }),
  } as Response;
}

function json(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function wrap(children: ReactNode, locale: "en" | "hi" = "en") {
  return render(
    <LocaleProvider initialLocale={locale}>
      <ConsentProvider>{children}</ConsentProvider>
    </LocaleProvider>,
  );
}

let fetchMock: ReturnType<typeof vi.fn>;

/**
 * The consent store caches one snapshot per write and resets on a local-data event.
 * Tests write storage directly, so they announce it the same way the app does;
 * otherwise a snapshot from a previous case would leak into the next one.
 */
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

beforeEach(() => {
  window.localStorage.clear();
  notifyLocalDataChanged();
  resetAiStatusForTests();
  fetchMock = vi.fn(async (input: RequestInfo | URL) =>
    String(input).includes("/api/health/ready") ? ready(false) : json({}, 404),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AiBadge — the label and the model identifier", () => {
  it("labels generated content and names the model reported by /api/health/ready", async () => {
    fetchMock.mockResolvedValue(ready(true));
    wrap(<AiBadge kind="generated" />);
    const badge = await screen.findByTestId("ai-badge");
    expect(badge).toHaveAttribute("data-ai", "generated");
    expect(badge).toHaveTextContent(DICTIONARIES.en["ai.badge.generated"]);
    await waitFor(() => expect(badge).toHaveTextContent(MODEL));
  });

  it("refuses to claim generated content when no model is configured", async () => {
    fetchMock.mockResolvedValue(ready(false));
    wrap(<AiBadge kind="generated" />);
    const badge = await screen.findByTestId("ai-badge");
    expect(badge).toHaveAttribute("data-ai", "not-configured");
    expect(badge).toHaveTextContent(DICTIONARIES.en["ai.badge.notConfigured"]);
    expect(badge).not.toHaveTextContent("AI-generated");
  });

  it("falls back to the not-configured state when the probe fails", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    wrap(<AiBadge kind="generated" />);
    const badge = await screen.findByTestId("ai-badge");
    expect(badge).toHaveAttribute("data-ai", "not-configured");
  });

  it("marks a deterministic block as not AI in both locales", () => {
    for (const locale of ["en", "hi"] as const) {
      const { unmount } = wrap(<AiBadge kind="fallback" />, locale);
      const badge = screen.getByTestId("ai-badge");
      expect(badge).toHaveAttribute("data-ai", "fallback");
      expect(badge).toHaveTextContent(DICTIONARIES[locale]["ai.badge.fallback"]);
      unmount();
    }
  });
});

describe("AiSurface and FallbackAnswer — structurally different", () => {
  it("keeps the answer region polite so a replacement is announced once", () => {
    wrap(
      <AiSurface kind="generated">
        <p>Generated body</p>
      </AiSurface>,
    );
    expect(screen.getByTestId("ai-answer-region")).toHaveAttribute("aria-live", "polite");
  });

  it("renders the fallback with its own heading, data marker and no AI label", () => {
    wrap(<FallbackAnswer fallback={fallback} />);
    const surface = screen.getByTestId("ai-surface");
    expect(surface).toHaveAttribute("data-ai", "fallback");
    expect(surface).toHaveTextContent(DICTIONARIES.en["ai.fallback.heading"]);
    expect(within(surface).getByTestId("ai-badge")).toHaveAttribute("data-ai", "fallback");
    expect(surface).toHaveTextContent(fallback.reason);
    expect(surface).toHaveTextContent(fallback.limitation);
  });

  it("uses a different surface treatment for generated and fallback blocks", () => {
    const generated = wrap(
      <AiSurface kind="generated">
        <p>Generated body</p>
      </AiSurface>,
    );
    const generatedClass = screen.getByTestId("ai-surface").className;
    generated.unmount();
    wrap(<FallbackAnswer fallback={fallback} />);
    const fallbackClass = screen.getByTestId("ai-surface").className;
    expect(generatedClass).not.toBe(fallbackClass);
    expect(generatedClass).toContain("surface-ai");
    expect(fallbackClass).toContain("bg-sunken");
  });

  it("translates the fallback heading into Hindi", () => {
    wrap(
      <FallbackAnswer
        fallback={buildFallback({ workflow: "copilot", code: "AI_DISABLED", language: "hi" })}
      />,
      "hi",
    );
    expect(screen.getByTestId("ai-surface")).toHaveTextContent(
      DICTIONARIES.hi["ai.fallback.heading"],
    );
  });
});

describe("EvidenceChips — the bundle is the allowlist", () => {
  const bundle = ["aq.current", "band.current", "rule.ventilate_before_peak"];

  it("keeps only ids that are in the supplied bundle", () => {
    expect(usableEvidenceIds([...bundle, "aq.tomorrow"], bundle)).toEqual(bundle);
  });

  it("drops an id that does not match the evidence-id pattern", () => {
    expect(usableEvidenceIds(["AQ.CURRENT", "aq.current"], ["AQ.CURRENT", "aq.current"])).toEqual([
      "aq.current",
    ]);
  });

  it("renders one chip per usable id and none for an unknown id", () => {
    wrap(<EvidenceChips ids={["aq.current", "aq.invented"]} bundleIds={bundle} />);
    const chips = screen.getByTestId("evidence-chips");
    expect(chips.querySelectorAll("[data-evidence-id]")).toHaveLength(1);
    expect(chips).toHaveTextContent("aq.current");
    expect(chips).not.toHaveTextContent("aq.invented");
  });

  it("renders nothing at all when no cited id belongs to the bundle", () => {
    wrap(<EvidenceChips ids={["aq.invented"]} bundleIds={bundle} />);
    expect(screen.queryByTestId("evidence-chips")).toBeNull();
  });
});

describe("AiDisclosure — the list matches the gate", () => {
  it("omits the household line while sharing is off and includes it when on", () => {
    const off = wrap(<AiDisclosure householdIncluded={false} />);
    expect(screen.getByTestId("ai-disclosure")).not.toHaveTextContent(
      DICTIONARIES.en["ai.disclosure.sent.household"],
    );
    off.unmount();
    wrap(<AiDisclosure householdIncluded />);
    expect(screen.getByTestId("ai-disclosure")).toHaveTextContent(
      DICTIONARIES.en["ai.disclosure.sent.household"],
    );
  });

  it("always names what is never sent, and says nothing has left when no model is configured", () => {
    wrap(<AiDisclosure />);
    const node = screen.getByTestId("ai-disclosure");
    for (const key of [
      "ai.disclosure.never.ledger",
      "ai.disclosure.never.rooms",
      "ai.disclosure.never.identity",
      "ai.disclosure.sent.airQuality",
    ] as const) {
      expect(node).toHaveTextContent(DICTIONARIES.en[key]);
    }
    expect(node).toHaveTextContent(DICTIONARIES.en["ai.disclosure.disabled"]);
    expect(node).toHaveTextContent("ai.google.dev/gemini-api/docs/pricing");
  });

  it("states that a request leaves only on Ask when a model is configured", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) =>
      String(input).includes("/api/health/ready") ? ready(true) : json({}, 404),
    );
    wrap(<AiDisclosure />);
    const node = screen.getByTestId("ai-disclosure");
    await waitFor(() => expect(node).toHaveTextContent(DICTIONARIES.en["ai.disclosure.live"]));
    expect(node).not.toHaveTextContent(DICTIONARIES.en["ai.disclosure.disabled"]);
  });
});

describe("ScopeChip — what the workflow can actually see", () => {
  it("states which scopes were supplied and that household answers are excluded", () => {
    wrap(<ScopeChip scopes={["aq", "band", "rule"]} />);
    const chip = screen.getByTestId("scope-chip");
    expect(chip).toHaveAttribute("data-household", "excluded");
    expect(chip).toHaveTextContent(DICTIONARIES.en["ai.scope.aq"]);
    expect(chip).toHaveTextContent(DICTIONARIES.en["ai.scope.householdOff"]);
  });

  it("says household answers are included only when they are", () => {
    wrap(<ScopeChip scopes={["aq"]} householdIncluded />);
    const chip = screen.getByTestId("scope-chip");
    expect(chip).toHaveAttribute("data-household", "included");
    expect(chip).toHaveTextContent(DICTIONARIES.en["ai.scope.householdOn"]);
  });

  it("admits an empty scope instead of implying evidence exists", () => {
    wrap(<ScopeChip scopes={[]} />);
    expect(screen.getByTestId("scope-chip")).toHaveTextContent(DICTIONARIES.en["ai.scope.none"]);
  });
});

describe("RefusalCard — an answer, not an error", () => {
  it("gives every refusal reason exactly two real, distinct links", () => {
    for (const reason of REFUSAL_REASONS) {
      const redirects = REFUSAL_REDIRECTS[reason];
      expect(redirects).toHaveLength(2);
      expect(new Set(redirects.map((item) => item.href)).size).toBe(2);
      for (const redirect of redirects) expect(redirect.href.startsWith("/")).toBe(true);
    }
  });

  it("renders the reason and both redirects without AI or error styling", () => {
    wrap(<RefusalCard reason="medical_prediction" />);
    const card = screen.getByTestId("refusal-card");
    expect(card).toHaveAttribute("data-ai", "refusal");
    expect(card).toHaveAttribute("role", "note");
    expect(card).toHaveTextContent(DICTIONARIES.en["ai.refusal.reason.medical_prediction"]);
    const links = within(card).getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(links.map((link) => link.getAttribute("href"))).toEqual(
      REFUSAL_REDIRECTS.medical_prediction.map((item) => item.href),
    );
  });
});

describe("AiUnavailable — no dead end and no pressure", () => {
  it("names the failure code and offers a retry only when one could help", () => {
    const retry = vi.fn();
    wrap(<AiUnavailable code="AI_TIMEOUT" onRetry={retry} />);
    expect(screen.getByTestId("ai-unavailable")).toHaveTextContent("AI_TIMEOUT");
    expect(
      screen.getByRole("button", { name: DICTIONARIES.en["ai.unavailable.retry"] }),
    ).toBeVisible();
  });

  it("does not offer a pointless retry for a disabled narrator", () => {
    wrap(<AiUnavailable code="AI_DISABLED" onRetry={() => {}} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("AiConsent — preferences, never activation", () => {
  it("defaults both preferences off and disables household sharing", async () => {
    wrap(<AiConsent />);
    const narration = screen.getByTestId("consent-ai-narration");
    const household = screen.getByTestId("consent-household");
    expect(narration).toHaveAttribute("aria-checked", "false");
    expect(household).toHaveAttribute("aria-checked", "false");
    expect(household).toBeDisabled();
    expect(window.localStorage.getItem(CONSENT_KEY)).toBeNull();
  });

  it("saves the narration preference and then permits household sharing", async () => {
    const user = userEvent.setup();
    wrap(<AiConsent />);
    await user.click(screen.getByTestId("consent-ai-narration"));
    await waitFor(() =>
      expect(screen.getByTestId("consent-ai-narration")).toHaveAttribute("aria-checked", "true"),
    );
    const stored = JSON.parse(window.localStorage.getItem(CONSENT_KEY) ?? "{}");
    expect(stored.aiNarration).toBe(true);
    expect(stored.shareHouseholdContext).toBe(false);
    expect(screen.getByTestId("consent-household")).not.toBeDisabled();
    expect(screen.getByTestId("settings-ai-notice")).toHaveTextContent(
      DICTIONARIES.en["settings.ai.saved"],
    );
  });

  it("keeps household sharing false when narration alone is enabled", async () => {
    const user = userEvent.setup();
    wrap(<AiConsent />);
    await user.click(screen.getByTestId("consent-ai-narration"));
    expect(screen.getByTestId("consent-household")).toHaveAttribute("aria-checked", "false");
    expect(screen.getByTestId("ai-disclosure")).not.toHaveTextContent(
      DICTIONARIES.en["ai.disclosure.sent.household"],
    );
  });

  it("allows household sharing without changing the narration answer", async () => {
    const user = userEvent.setup();
    wrap(<AiConsent />);
    await user.click(screen.getByTestId("consent-ai-narration"));
    await user.click(screen.getByTestId("consent-household"));
    const stored = JSON.parse(window.localStorage.getItem(CONSENT_KEY) ?? "{}");
    expect(stored).toMatchObject({ aiNarration: true, shareHouseholdContext: true });
    expect(screen.getByTestId("ai-disclosure")).toHaveTextContent(
      DICTIONARIES.en["ai.disclosure.sent.household"],
    );
  });

  it("clears household sharing when narration is withdrawn, leaving no dormant permission", async () => {
    const user = userEvent.setup();
    wrap(<AiConsent />);
    await user.click(screen.getByTestId("consent-ai-narration"));
    await user.click(screen.getByTestId("consent-household"));
    await user.click(screen.getByTestId("consent-ai-narration"));
    const stored = JSON.parse(window.localStorage.getItem(CONSENT_KEY) ?? "{}");
    expect(stored).toMatchObject({ aiNarration: false, shareHouseholdContext: false });
    expect(screen.getByTestId("consent-household")).toBeDisabled();
  });

  it("discards an invalid stored record instead of trusting it", () => {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: 1, aiNarration: "yes" }));
    notifyLocalDataChanged();
    wrap(<AiConsent />);
    expect(screen.getByTestId("consent-ai-narration")).toHaveAttribute("aria-checked", "false");
    expect(window.localStorage.getItem(CONSENT_KEY)).toBeNull();
  });

  it("withdraws the record and reports how many were removed", async () => {
    const user = userEvent.setup();
    seedConsent(true, true);
    wrap(<AiConsent />);
    await user.click(screen.getByTestId("settings-ai-withdraw"));
    await waitFor(() => expect(window.localStorage.getItem(CONSENT_KEY)).toBeNull());
    expect(screen.getByTestId("settings-ai-notice")).toHaveTextContent(
      DICTIONARIES.en["settings.ai.withdrawnCount"].replace("{count}", "1"),
    );
  });

  it("never describes the preferences as activating AI", async () => {
    for (const locale of ["en", "hi"] as const) {
      const { unmount } = wrap(<AiConsent />, locale);
      const note = screen.getByTestId("settings-ai-disabled-note");
      expect(note).toHaveTextContent(DICTIONARIES[locale]["settings.ai.statusDisabledExplain"]);
      expect(screen.getByTestId("settings-ai-status")).toHaveTextContent(
        DICTIONARIES[locale]["settings.ai.statusOff"],
      );
      unmount();
    }
  });
});

describe("AiPreview — a static example, not a request (OD-3.15, R-66)", () => {
  it("says the example is not generated output, in both languages", () => {
    for (const locale of ["en", "hi"] as const) {
      const { unmount } = wrap(<AiPreview />, locale);
      const example = screen.getByTestId("ai-preview-example");
      expect(example).toHaveTextContent(DICTIONARIES[locale]["ai.preview.exampleLabel"]);
      expect(example).not.toHaveTextContent(DICTIONARIES[locale]["ai.badge.generated"]);
      unmount();
    }
  });

  it("makes no request at all, even when both preferences are on", async () => {
    seedConsent(true, true);
    wrap(<AiPreview />);
    expect(screen.getByTestId("ai-preview")).toHaveAttribute("data-request", "none");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("ai-preview-submit")).toBeNull();
    expect(screen.queryByTestId("ai-surface")).toBeNull();
  });

  it("describes the scope a real request would carry without claiming one was made", () => {
    wrap(<AiPreview />);
    const chip = screen.getByTestId("scope-chip");
    expect(chip).toHaveAttribute("data-household", "excluded");
    expect(chip).toHaveTextContent(DICTIONARIES.en["ai.scope.aq"]);
    expect(chip).toHaveTextContent(DICTIONARIES.en["ai.scope.householdOff"]);
  });
});

describe("AiMethodology — truthful about the model", () => {
  it("says no model is configured when readiness reports none", async () => {
    fetchMock.mockResolvedValue(ready(false));
    wrap(<AiMethodology />);
    await waitFor(() =>
      expect(screen.getByTestId("methodology-ai-model")).toHaveTextContent(
        DICTIONARIES.en["methodology.ai.modelNotConfigured"],
      ),
    );
    expect(screen.getByTestId("methodology-ai-model")).not.toHaveTextContent(MODEL);
  });

  it("names the model from the readiness probe when one is configured", async () => {
    fetchMock.mockResolvedValue(ready(true));
    wrap(<AiMethodology />);
    await waitFor(() =>
      expect(screen.getByTestId("methodology-ai-model")).toHaveTextContent(MODEL),
    );
  });

  it("makes no accuracy, safety or measured-quality claim", async () => {
    fetchMock.mockResolvedValue(ready(true));
    wrap(<AiMethodology />);
    const node = screen.getByTestId("methodology-ai");
    const text = (node.textContent ?? "").toLowerCase();
    for (const forbidden of ["accurate", "certified", "guarantee", "100%", "measured quality"]) {
      expect(text).not.toContain(forbidden);
    }
  });
});
