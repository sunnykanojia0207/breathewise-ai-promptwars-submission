import { describe, expect, it } from "vitest";
import { cn } from "@/lib/cn";

describe("cn", () => {
  it("merges conditional classes", () => {
    expect(cn("px-2", false && "hidden", "text-sm")).toBe("px-2 text-sm");
  });

  it("resolves conflicting Tailwind utilities last-wins", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
    expect(cn("text-[var(--text-muted)]", "text-[var(--text-primary)]")).toBe(
      "text-[var(--text-primary)]",
    );
  });

  it("accepts arrays and objects", () => {
    expect(cn(["a", { b: true, c: false }])).toBe("a b");
  });
});
