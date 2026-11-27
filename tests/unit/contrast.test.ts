import { describe, expect, it } from "vitest";

/**
 * Contrast gate (DESIGN.md §3.6). Values are the shipped tokens; the test fails
 * if a token is darkened/lightened past AA, so the palette cannot drift silently.
 *
 * Ratio formula: WCAG 2.2 relative luminance.
 */
function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT_PAIRS: [string, string, string][] = [
  ["text-primary on canvas", "#121915", "#FBFAF6"],
  ["text-secondary on surface", "#45524C", "#FFFFFF"],
  ["text-muted on surface", "#62706A", "#FFFFFF"],
  ["text-muted on sunken", "#62706A", "#F4F3ED"],
  ["button foreground on primary", "#FBFAF6", "#1B5C48"],
  ["teal AI text on AI mist", "#0E5A5B", "#EFF6F5"],
  ["sidebar inactive nav", "#A9CDBA", "#0C2A22"],
  ["sidebar tagline", "#6FAE93", "#0C2A22"],
  ["sidebar active label", "#D6E7DE", "#10382C"],
  ["caution text", "#7E5210", "#FCF6E8"],
  ["danger text", "#7C3626", "#F7E4DD"],
  ["band 1", "#0F6B45", "#E3F2E8"],
  ["band 3", "#7E5210", "#FBF0D6"],
  ["band 6", "#6E1F16", "#F5D7D0"],
];

describe("token contrast (WCAG 2.2 AA)", () => {
  it.each(TEXT_PAIRS)("%s clears 4.5:1 for body text", (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the focus ring distinguishable from the canvas", () => {
    expect(contrast("#1B5C48", "#FBFAF6")).toBeGreaterThanOrEqual(3);
  });
});
