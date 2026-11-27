import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  fixtureSchema,
  manifestSchema,
  type Fixture,
  type FixtureManifest,
} from "@/contracts/fixture";

/**
 * The only place a fixture is read. Server-only: the client can never import a
 * fixture file, so a value cannot reach the DOM without passing through the
 * view model and its provenance.
 *
 * Reads are cached per process; fixtures are immutable in a given build.
 */
const FIXTURE_ROOT = path.join(process.cwd(), "data", "fixtures");

let manifestCache: FixtureManifest | undefined;
const fixtureCache = new Map<string, Fixture>();

export class FixtureError extends Error {
  override readonly name = "FixtureError";
}

export async function loadManifest(): Promise<FixtureManifest> {
  if (manifestCache) return manifestCache;
  const raw = await readFile(path.join(FIXTURE_ROOT, "manifest.json"), "utf8");
  const parsed = manifestSchema.safeParse(JSON.parse(raw) as unknown);
  if (!parsed.success) {
    throw new FixtureError(
      `Fixture manifest is invalid: ${parsed.error.issues[0]?.message ?? "unknown"}`,
    );
  }
  manifestCache = parsed.data;
  return manifestCache;
}

export async function loadFixture(fixtureId: string): Promise<Fixture> {
  const cached = fixtureCache.get(fixtureId);
  if (cached) return cached;

  const manifest = await loadManifest();
  const entry = manifest.entries.find((candidate) => candidate.fixtureId === fixtureId);
  if (!entry) throw new FixtureError(`No manifest entry for fixture "${fixtureId}"`);

  const raw = await readFile(path.join(FIXTURE_ROOT, entry.file), "utf8");
  const parsed = fixtureSchema.safeParse(JSON.parse(raw) as unknown);
  if (!parsed.success) {
    throw new FixtureError(
      `Fixture "${fixtureId}" does not satisfy the contract: ${parsed.error.issues[0]?.message ?? "unknown"}`,
    );
  }

  // Manifest and fixture must agree; a mismatch means one of them was edited alone.
  const fixture = parsed.data;
  if (fixture.fixtureId !== entry.fixtureId || fixture.basis !== entry.basis) {
    throw new FixtureError(`Fixture "${fixtureId}" disagrees with its manifest entry`);
  }

  fixtureCache.set(fixtureId, fixture);
  return fixture;
}

/** The fixture the demo build serves. Named, not globbed: no accidental fixture joins the app. */
export const DEMO_FIXTURE_ID = "mumbai-synthetic-2026-11-20T09Z";

export function loadDemoFixture(): Promise<Fixture> {
  return loadFixture(DEMO_FIXTURE_ID);
}
