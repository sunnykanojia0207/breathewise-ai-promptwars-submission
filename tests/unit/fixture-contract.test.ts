import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fixtureSchema, manifestSchema, type Fixture } from "@/contracts/fixture";

const ROOT = path.join(process.cwd(), "data", "fixtures");

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await readFile(path.join(ROOT, file), "utf8")) as unknown;
}

async function loadFixture(): Promise<Fixture> {
  const parsed = fixtureSchema.safeParse(await readJson("mumbai-synthetic.json"));
  if (!parsed.success) throw new Error(parsed.error.issues.map((i) => i.message).join("; "));
  return parsed.data;
}

describe("fixture contract", () => {
  it("accepts the shipped fixture and manifest", async () => {
    const fixture = await loadFixture();
    const manifest = manifestSchema.safeParse(await readJson("manifest.json"));
    expect(manifest.success).toBe(true);
    expect(fixture.basis).toBe("synthetic");
    expect(fixture.area.resolution).toBe("regional model grid");
    expect(fixture.unit).toBe("µg/m³");
    expect(fixture.forecast.length).toBeGreaterThanOrEqual(3);
  });

  it("agrees with its manifest entry", async () => {
    const fixture = await loadFixture();
    const manifest = manifestSchema.parse(await readJson("manifest.json"));
    const entry = manifest.entries.find((candidate) => candidate.fixtureId === fixture.fixtureId);
    expect(entry).toBeDefined();
    expect(entry?.basis).toBe(fixture.basis);
    expect(entry?.sourceId).toBe(fixture.source.id);
    expect(entry?.licence).toBe(fixture.source.licence);
    expect(entry?.note.toLowerCase()).toContain("not captured");
  });

  it("keeps forecast timestamps chronological and unique", async () => {
    const fixture = await loadFixture();
    const times = fixture.forecast.map((point) => Date.parse(point.at));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(new Set(times).size).toBe(times.length);
  });

  it("rejects a synthetic fixture that borrows a live provider id", async () => {
    const base = await loadFixture();
    const tampered = { ...base, source: { ...base.source, id: "open-meteo-cams" } };
    expect(fixtureSchema.safeParse(tampered).success).toBe(false);
  });

  it("rejects a kilometre resolution", async () => {
    const base = await loadFixture();
    const tampered = { ...base, area: { ...base.area, resolution: "≈45 km grid" } };
    expect(fixtureSchema.safeParse(tampered).success).toBe(false);
  });

  it("rejects an unsupported unit, a duplicate point and out-of-order points", async () => {
    const base = await loadFixture();
    expect(fixtureSchema.safeParse({ ...base, unit: "mg/m3" }).success).toBe(false);

    const duplicate = { ...base, forecast: [base.forecast[0], base.forecast[0], base.forecast[2]] };
    expect(fixtureSchema.safeParse(duplicate).success).toBe(false);

    const reversed = { ...base, forecast: [...base.forecast].reverse() };
    expect(fixtureSchema.safeParse(reversed).success).toBe(false);
  });

  it("rejects a forecast point before the observation and a missing limitation", async () => {
    const base = await loadFixture();
    const earlier = {
      ...base,
      forecast: [{ at: "2026-11-19T00:00:00.000Z", value: 40 }, ...base.forecast],
    };
    expect(fixtureSchema.safeParse(earlier).success).toBe(false);
    expect(fixtureSchema.safeParse({ ...base, limitations: [] }).success).toBe(false);
  });

  it("rejects unknown keys instead of ignoring them", async () => {
    const base = await loadFixture();
    expect(fixtureSchema.safeParse({ ...base, aqi: 128 }).success).toBe(false);
  });
});
