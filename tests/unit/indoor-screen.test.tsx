import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { LocaleProvider } from "@/components/providers/locale-provider";
import { ConsentProvider } from "@/components/providers/consent-provider";
import { HouseholdProvider } from "@/components/providers/household-provider";
import { IndoorsScreen } from "@/features/indoors/indoors-screen";
import { buildIndoorPlan, planActionIds } from "@/domain/indoor";
import { clearAllLocalData } from "@/lib/household-store";
import {
  dimensionError,
  householdToIndoorInput,
  parseAch,
  parseDimension,
  roomFromDraft,
} from "@/features/indoors/indoor-input";
import type { Household } from "@/contracts/household";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
}));

const STAMP = "2026-11-24T06:40:00.000Z";

function household(overrides: Partial<Household> = {}): Household {
  return {
    v: 1,
    savedAt: STAMP,
    kitchenExhaust: "sometimes",
    hasPurifier: false,
    indoorSources: ["incense"],
    sensitiveMember: "no",
    ...overrides,
  };
}

function renderScreen({
  stored = null,
  locale = "en",
}: {
  stored?: Household | null;
  locale?: "en" | "hi";
} = {}) {
  if (stored) window.localStorage.setItem("bw.v1.household", JSON.stringify(stored));
  // The coach on this screen reads the consent store (Phase 3.8), so the provider is
  // part of the screen's real environment now.
  return render(
    <LocaleProvider initialLocale={locale}>
      <ConsentProvider>
        <HouseholdProvider>
          <IndoorsScreen />
        </HouseholdProvider>
      </ConsentProvider>
    </LocaleProvider>,
  );
}

const renderedIds = () =>
  screen.queryAllByTestId("indoor-action").map((node) => node.getAttribute("data-action-id"));

const text = (node: HTMLElement) => (node.textContent ?? "").replace(/\u00A0/g, " ");

function chooseHvac(label: RegExp) {
  fireEvent.click(screen.getByRole("button", { name: label }));
}

beforeEach(() => {
  clearAllLocalData();
  window.localStorage.clear();
});

describe("indoor screen — pure input mapping", () => {
  it("omits an unanswered sensitivity answer instead of coercing it", () => {
    const input = householdToIndoorInput(household({ sensitiveMember: undefined }), null);
    expect(input).not.toHaveProperty("sensitiveMember");
    expect(input).not.toHaveProperty("hvac");
    expect(input.kitchenExhaust).toBe("sometimes");
    expect(input.indoorSources).toEqual(["incense"]);
  });

  it("passes the session answer through when it exists, including 'prefer-not-to-say'", () => {
    expect(householdToIndoorInput(household(), "yes").hvac).toBe("yes");
    expect(
      householdToIndoorInput(household({ sensitiveMember: "prefer-not-to-say" }), "no"),
    ).toEqual({
      kitchenExhaust: "sometimes",
      hasPurifier: false,
      indoorSources: ["incense"],
      sensitiveMember: "prefer-not-to-say",
      hvac: "no",
    });
  });

  it("accepts a dimension only inside 0.5–20 m and treats a comma as a decimal", () => {
    expect(parseDimension("4")).toBe(4);
    expect(parseDimension(" 4,5 ")).toBe(4.5);
    expect(parseDimension("0.5")).toBe(0.5);
    expect(parseDimension("20")).toBe(20);
    for (const bad of ["", "0.4", "20.1", "0", "-3", "abc", "Infinity"]) {
      expect(parseDimension(bad)).toBeNull();
    }
  });

  it("requires all three dimensions before it produces a room", () => {
    expect(roomFromDraft({ lengthM: "4", widthM: "3", heightM: "2.8" })).toEqual({
      lengthM: 4,
      widthM: 3,
      heightM: 2.8,
    });
    expect(roomFromDraft({ lengthM: "4", widthM: "3", heightM: "" })).toBeNull();
    expect(roomFromDraft({ lengthM: "4", widthM: "3", heightM: "0.1" })).toBeNull();
  });

  it("explains a bad field without complaining about an empty one", () => {
    expect(dimensionError("")).toBeNull();
    expect(dimensionError("4")).toBeNull();
    expect(dimensionError("abc")).toBe("number");
    expect(dimensionError("0.1")).toBe("range");
    expect(dimensionError("25")).toBe("range");
  });

  it("passes any finite ACH to the domain and rejects a non-number", () => {
    expect(parseAch("4.9")).toBe(4.9);
    expect(parseAch("0")).toBe(0);
    expect(parseAch("40")).toBe(40);
    expect(parseAch("")).toBeNull();
    expect(parseAch("four")).toBeNull();
  });
});

describe("indoor screen — initial state", () => {
  it("shows the limitation notice first, without any household answers", () => {
    renderScreen();

    const notice = screen.getByTestId("indoors-notice");
    expect(notice).toHaveTextContent("No indoor sensor is connected");
    expect(notice).toHaveTextContent("cannot measure indoor PM2.5");
    expect(notice).toHaveTextContent("never a measured indoor exposure result");
    // Not dismissible: there is no button inside the notice.
    expect(within(notice).queryAllByRole("button")).toHaveLength(0);

    expect(screen.getByTestId("indoors-context")).toHaveAttribute("data-state", "empty");
    expect(screen.getByTestId("indoor-plan-absent")).toBeInTheDocument();
    expect(screen.getByTestId("sizing-result")).toHaveAttribute("data-state", "unavailable");
    expect(screen.queryAllByTestId("indoor-action")).toHaveLength(0);
    expect(screen.getByTestId("indoors-screen")).toHaveAttribute("data-hvac", "unanswered");
  });

  it("asks the HVAC question but changes nothing until it is answered", () => {
    renderScreen({ stored: household() });

    const question = screen.getByTestId("indoors-hvac");
    expect(question).toHaveAttribute("data-value", "unanswered");
    expect(question).toHaveTextContent("split or window air conditioner does not count");
    expect(renderedIds()).toEqual(
      planActionIds(buildIndoorPlan(householdToIndoorInput(household(), null))),
    );
  });
});

describe("indoor screen — the plan is the domain output", () => {
  it("renders the exact ids, order and tiers the engine returned", () => {
    renderScreen({ stored: household() });

    const expected = buildIndoorPlan(householdToIndoorInput(household(), null));
    const plan = screen.getByTestId("indoor-plan");

    expect(plan).toHaveAttribute("data-action-count", String(expected.actionCount));
    expect(plan).toHaveAttribute("data-tiers", expected.groups.map((g) => g.tier).join(","));
    expect(renderedIds()).toEqual(planActionIds(expected));
    expect(
      screen.getAllByTestId("indoor-tier").map((tier) => tier.getAttribute("data-tier")),
    ).toEqual(expected.groups.map((group) => group.tier));
    expect(screen.getAllByTestId("indoor-action")).toHaveLength(expected.actionCount);
  });

  it("shows each action's own why and a citation, never an effect size", () => {
    renderScreen({ stored: household({ indoorSources: ["wood-coal"] }) });

    const cards = screen.getAllByTestId("indoor-action");
    for (const card of cards) {
      expect(card.querySelector("a[href^='https://']")).not.toBeNull();
      expect(text(card)).not.toMatch(/%|µg|efficiency|removes all/);
    }
    expect(screen.getByTestId("indoor-plan")).not.toHaveTextContent("µg/m³");
  });

  it("changes which actions apply when a purifier already exists", () => {
    renderScreen({ stored: household({ hasPurifier: true }) });
    const withPurifier = renderedIds();
    expect(withPurifier).toContain("low-cost/replace-cleaner-filter");
    expect(withPurifier).not.toContain("equipment/portable-air-cleaner");
  });

  it("keeps the action set identical for a sensitive member and only reorders", () => {
    const withSensitive = buildIndoorPlan(
      householdToIndoorInput(household({ sensitiveMember: "yes" }), null),
    );
    renderScreen({ stored: household({ sensitiveMember: "yes" }) });

    const plain = planActionIds(buildIndoorPlan(householdToIndoorInput(household(), null)));
    expect([...renderedIds()].sort()).toEqual([...plain].sort());
    expect(renderedIds()).toEqual(planActionIds(withSensitive));
    expect(renderedIds()[0]).toBe("free/keep-smoke-away-from-sleeper");
  });

  it("tells a home without an exhaust to fit one, not to run one", () => {
    renderScreen({ stored: household({ kitchenExhaust: "no" }) });
    const ids = renderedIds();

    expect(ids).not.toContain("free/exhaust-every-cook");
    expect(ids).not.toContain("low-cost/clean-exhaust-grille");
    expect(ids).toContain("equipment/outdoor-vented-exhaust");
    expect(screen.getAllByTestId("indoor-tier").at(-1)).toHaveAttribute("data-tier", "equipment");
  });
});

describe("indoor screen — the HVAC answer is session-only", () => {
  it("adds the filter action only after 'yes'", () => {
    renderScreen({ stored: household({ kitchenExhaust: "yes" }) });
    expect(renderedIds()).not.toContain("low-cost/hvac-filter");

    chooseHvac(/Yes, ducted with a filter/);
    expect(renderedIds()).toEqual(
      planActionIds(
        buildIndoorPlan(householdToIndoorInput(household({ kitchenExhaust: "yes" }), "yes")),
      ),
    );
    expect(renderedIds()).toContain("low-cost/hvac-filter");

    chooseHvac(/^No$/);
    expect(renderedIds()).not.toContain("low-cost/hvac-filter");

    chooseHvac(/Not sure/);
    expect(renderedIds()).not.toContain("low-cost/hvac-filter");
  });

  it("writes no storage key and calls no network for the answer", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    renderScreen({ stored: household({ kitchenExhaust: "yes" }) });
    const before = Object.keys(window.localStorage).sort();

    chooseHvac(/Yes, ducted with a filter/);
    chooseHvac(/Not sure/);

    expect(Object.keys(window.localStorage).sort()).toEqual(before);
    expect(JSON.stringify(window.localStorage)).not.toContain("hvac");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

describe("indoor screen — purifier sizing", () => {
  function fillRoom(length = "4", width = "3", height = "2.8") {
    fireEvent.change(screen.getByLabelText("Length"), { target: { value: length } });
    fireEvent.change(screen.getByLabelText("Width"), { target: { value: width } });
    fireEvent.change(screen.getByLabelText("Height"), { target: { value: height } });
  }

  it("goes from unavailable to a result only when all three dimensions are valid", () => {
    renderScreen();

    fireEvent.change(screen.getByLabelText("Length"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("Width"), { target: { value: "3" } });
    expect(screen.getByTestId("sizing-result")).toHaveAttribute("data-state", "unavailable");

    fireEvent.change(screen.getByLabelText("Height"), { target: { value: "2.8" } });
    const result = screen.getByTestId("sizing-result");
    expect(result).toHaveAttribute("data-state", "available");
    expect(text(screen.getByTestId("sizing-cadr"))).toBe("164.64 m³/h");
    expect(result).toHaveTextContent("33.6 m³");
    expect(result).toHaveTextContent("arithmetic, not an indoor measurement");
    expect(result).toHaveTextContent("Check the device's rated CADR");
    const card = screen.getByTestId("indoors-sizing");
    expect(card).toHaveTextContent("Formula");
    expect(card).toHaveTextContent("CADR (m³/h) = room volume (m³) × ACH (air changes per hour)");
    expect(card).toHaveTextContent("Guide to Air Cleaners in the Home");
  });

  it("announces an unusable dimension and keeps the result unavailable", () => {
    renderScreen();

    fireEvent.change(screen.getByLabelText("Length"), { target: { value: "0.1" } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Length must be between 0.5 and 20 metres.",
    );
    expect(screen.getByLabelText("Length")).toHaveAttribute("aria-invalid", "true");

    fireEvent.change(screen.getByLabelText("Length"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("Width"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Height"), { target: { value: "2.8" } });
    expect(screen.getByLabelText("Length")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByTestId("sizing-result")).toHaveAttribute("data-state", "available");
  });

  it("shows the documented clamp instead of refusing an out-of-range assumption", () => {
    renderScreen();
    fillRoom();

    const ach = screen.getByLabelText("Air changes per hour");
    fireEvent.change(ach, { target: { value: "15" } });
    expect(text(screen.getByTestId("sizing-ach-used"))).toBe("12 ACH");
    expect(screen.getByTestId("sizing-ach-clamped")).toHaveTextContent("Sized at 12");
    expect(text(screen.getByTestId("sizing-cadr"))).toBe("403.2 m³/h");

    fireEvent.change(ach, { target: { value: "0.5" } });
    expect(text(screen.getByTestId("sizing-ach-used"))).toBe("1 ACH");
    expect(screen.getByTestId("sizing-ach-clamped")).toHaveTextContent("Sized at 1");
  });

  it("sizes at 4.9 without a clamp note when the assumption is untouched", () => {
    renderScreen();
    fillRoom();

    expect(text(screen.getByTestId("sizing-ach-used"))).toBe("4.9 ACH");
    expect(screen.queryByTestId("sizing-ach-clamped")).toBeNull();
  });

  it("stores no dimension and clears them on request", () => {
    renderScreen({ stored: household() });
    fillRoom();
    expect(screen.getByTestId("sizing-result")).toHaveAttribute("data-state", "available");

    const keys = Object.keys(window.localStorage).sort();
    expect(keys).toEqual(["bw.v1.household"]);
    expect(JSON.stringify(window.localStorage)).not.toMatch(/lengthM|widthM|heightM/);

    fireEvent.click(screen.getByRole("button", { name: "Clear dimensions" }));
    expect(screen.getByTestId("sizing-result")).toHaveAttribute("data-state", "unavailable");
  });
});

describe("indoor screen — languages, clearing and honesty", () => {
  it("renders the notice and the plan in Hindi", () => {
    renderScreen({ stored: household(), locale: "hi" });

    expect(screen.getByTestId("indoors-notice")).toHaveTextContent("कोई सेंसर नहीं जुड़ा है");
    expect(screen.getByTestId("indoor-plan")).toHaveTextContent("घर के अंदर के उपाय");
    expect(screen.getByLabelText("लंबाई")).toBeInTheDocument();
    expect(screen.getByTestId("sizing-result")).toHaveAttribute("data-state", "unavailable");
  });

  it("clears every stored record from this screen and returns to the empty state", () => {
    renderScreen({ stored: household() });
    expect(screen.getByTestId("indoors-context")).toHaveAttribute("data-state", "ready");

    fireEvent.click(screen.getByTestId("indoors-clear"));
    fireEvent.click(screen.getByTestId("indoors-clear-confirm"));

    expect(screen.getByTestId("indoors-context")).toHaveAttribute("data-state", "empty");
    expect(screen.getByTestId("indoor-plan-absent")).toBeInTheDocument();
    expect(Object.keys(window.localStorage)).toHaveLength(0);
    expect(screen.getByRole("status")).toHaveTextContent("Removed 1 saved records");
  });

  it("carries no concentration, percentage or sensor reading anywhere", () => {
    renderScreen({ stored: household() });
    const body = text(screen.getByTestId("indoors-screen"));

    expect(body).not.toMatch(/µg\/m³|µg|%|ppm|AQI/i);
    expect(body).not.toMatch(/measured (indoor )?(air|PM2\.5) (level|reading)/i);
  });
});
