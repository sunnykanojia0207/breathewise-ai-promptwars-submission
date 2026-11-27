/**
 * Client-bundle gate (Phase 3.10).
 *
 * `AI_ENABLED=false` is the only runtime state this build supports, and the provider
 * SDK must never be shipped to a browser. The build already places it in server chunks
 * only; this script makes that a gate instead of an observation, and the unit suite
 * exercises the same scanner on in-memory fixtures so a broken detector is caught
 * without a build.
 *
 * The package name is assembled from two fragments below. That is deliberate: the
 * boundary test forbids the literal SDK name anywhere in `src`, `app` or `scripts`, and a
 * gate that searches for a string is no reason to break that rule.
 *
 * Modes
 *  - default: scan the real `.next` output. Exit 1 on a finding, 0 when clean, 2 when
 *    there is no build to scan (so "clean" is never claimed without build output).
 *  - `--report`: also print the client bundle size and the largest chunks, which is the
 *    route-independent half of the size measurement (per-route attribution is measured
 *    in the browser by `tests/e2e/perf.spec.ts`).
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** The provider SDK's package name, kept out of the source as one literal (see the header). */
const PROVIDER_SDK = ["@google", "genai"].join("/");

/** Strings that must never reach a browser bundle. */
export const PROHIBITED: readonly { needle: string; why: string }[] = [
  { needle: "GEMINI", why: "provider environment naming" },
  { needle: "AIza", why: "Google API key prefix" },
  { needle: PROVIDER_SDK, why: "provider SDK import" },
  { needle: "generateContent", why: "provider call site" },
  { needle: "generativelanguage.googleapis.com", why: "provider endpoint" },
  { needle: "AI_PROVIDER_KEY", why: "provider credential variable" },
];

export interface BundleFinding {
  file: string;
  needle: string;
  why: string;
}

/** Pure scanner, so the test can prove it catches a planted string. */
export function scanText(
  file: string,
  text: string,
  needles: readonly { needle: string; why: string }[] = PROHIBITED,
): BundleFinding[] {
  return needles
    .filter((entry) => text.includes(entry.needle))
    .map((entry) => ({ file, needle: entry.needle, why: entry.why }));
}

function files(dir: string): string[] {
  const out: string[] = [];
  const walk = (current: string) => {
    for (const entry of readdirSync(current)) {
      const full = path.join(current, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(js|mjs|css|map)$/.test(entry)) out.push(full);
    }
  };
  walk(dir);
  return out;
}

export interface BundleScanResult {
  ok: boolean;
  findings: BundleFinding[];
  clientFiles: number;
  clientBytes: number;
  largest: { file: string; bytes: number }[];
  serverHasSdk: boolean;
}

export function scanBundle(root = process.cwd()): BundleScanResult | null {
  const staticDir = path.join(root, ".next", "static");
  const serverDir = path.join(root, ".next", "server");
  try {
    statSync(staticDir);
  } catch {
    return null;
  }

  const clientFiles = files(staticDir);
  const findings: BundleFinding[] = [];
  let clientBytes = 0;
  const sized: { file: string; bytes: number }[] = [];

  for (const file of clientFiles) {
    const text = readFileSync(file, "utf8");
    clientBytes += Buffer.byteLength(text);
    sized.push({ file: path.relative(root, file), bytes: Buffer.byteLength(text) });
    findings.push(...scanText(path.relative(root, file), text));
  }

  let serverHasSdk = false;
  try {
    for (const file of files(serverDir)) {
      if (readFileSync(file, "utf8").includes(PROVIDER_SDK)) serverHasSdk = true;
    }
  } catch {
    serverHasSdk = false;
  }

  return {
    ok: findings.length === 0,
    findings,
    clientFiles: clientFiles.length,
    clientBytes,
    largest: sized.sort((a, b) => b.bytes - a.bytes).slice(0, 5),
    serverHasSdk,
  };
}

function main(): number {
  const report = process.argv.includes("--report");
  const result = scanBundle();
  if (!result) {
    console.error("BUNDLE SCAN SKIPPED: no .next/static directory. Run `npx next build` first.");
    return 2;
  }
  for (const finding of result.findings) {
    console.error(`${finding.file}  ${finding.needle}  (${finding.why})`);
  }
  if (!result.ok) {
    console.error(
      `\nBUNDLE SCAN FAILED: ${result.findings.length} prohibited string(s) in client output.`,
    );
    return 1;
  }
  console.log(
    `BUNDLE SCAN PASSED: ${result.clientFiles} client files, ${Math.round(result.clientBytes / 1024)} kB, no prohibited provider strings; SDK in server output: ${result.serverHasSdk}.`,
  );
  if (report) {
    for (const chunk of result.largest) {
      console.log(`  ${Math.round(chunk.bytes / 1024)} kB  ${chunk.file}`);
    }
  }
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main());
}
