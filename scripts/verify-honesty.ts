/**
 * Honesty gate (Phase 3.10, roadmap row 2.7).
 *
 * The product rule is narrow and testable: **every number a reader sees must come
 * from an `EvidenceValue`, a formula, or a documented constant that carries its
 * citation.** Unit, contract and E2E tests already prove this behaviourally for the
 * numbers they touch; this script is the static gate that fails when a *new* literal
 * number is typed into rendered JSX or into copy.
 *
 * What it checks
 *  - `data/*.json`: provenance and citation shape. Fixtures must carry their identity
 *    and demo flag; reference files must name a source.
 *  - `messages/*.json`: a digit must be a placeholder, a unit, a citation, or an
 *    allowlisted documented constant (`ALLOWED`, each with a reason and a citation).
 *  - rendered JSX text: a digit in a text node must be an allowlisted documented
 *    constant. Values from props/state are interpolations and are never literals, so
 *    the parser sees `{…}` rather than a number.
 *
 * What it deliberately does not flag (documented so it is not a loophole): decorative
 * numbers, dates and clock values in data, ordinals, navigation labels, `aria-*`
 * values, CSS numbers, and test fixtures under `tests/`.
 *
 * Modes
 *  - default: scan the real tree. Exit 0 when clean, 1 when a finding exists.
 *  - `--self-test`: run the same detectors over planted in-memory examples. Exit 1
 *    when the planted numbers are caught (the expected negative-test result), 2 if a
 *    detector failed to catch one. **No file is written.**
 *  - `--chain`: the CI mode. Requires the real tree to be clean *and* the self-test to
 *    catch its planted examples; exit 0 only then.
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

export interface Finding {
  file: string;
  /** 0 for a JSON value without a resolvable line. */
  line: number;
  rule: "rendered-number" | "copy-number" | "data-provenance";
  detail: string;
}

export interface AllowedNumber {
  /** The token as written in copy, e.g. `24`, `4.9`, `10,000`. */
  token: string;
  /** What it is, in one clause. */
  reason: string;
  /** Where the constant or citation lives. */
  citation: string;
}

/**
 * Documented constants and units. Every entry is a *product threshold, format or
 * citation*, never a measurement: no concentration, forecast value, cost, percentage
 * or saving is allowlisted here, which is what makes a planted reading fail.
 */
export const ALLOWED: readonly AllowedNumber[] = [
  { token: "2.5", reason: "PM2.5 pollutant name", citation: "docs/DATA_SOURCES_AND_LICENSING.md" },
  {
    token: "4.0",
    reason: "CC BY 4.0 licence version",
    citation: "docs/DATA_SOURCES_AND_LICENSING.md",
  },
  {
    token: "2021",
    reason: "year of the WHO global air quality guidelines",
    citation: "docs/DATA_SOURCES_AND_LICENSING.md",
  },
  {
    token: "24",
    reason: "CPCB 24-hour averaging reference",
    citation: "src/contracts/air-quality.ts",
  },
  {
    token: "12",
    reason: "community 12-hour window; ACH maximum",
    citation: "src/contracts/community.ts, src/contracts/indoor.ts",
  },
  {
    token: "18",
    reason: "Today forecast horizon in hours",
    citation: "data/fixtures/mumbai-synthetic.json",
  },
  {
    token: "15",
    reason: "ventilation minutes cited from the action library",
    citation: "data/reference/indoor-actions.json",
  },
  {
    token: "13",
    reason: "MERV 13 filter rating cited from EPA guidance",
    citation: "data/reference/indoor-actions.json",
  },
  {
    token: "10",
    reason: "age threshold for a sensitive member, cited from the household guidance",
    citation: "docs/DESIGN.md §household",
  },
  {
    token: "65",
    reason: "age threshold for a sensitive member, cited from the household guidance",
    citation: "docs/DESIGN.md §household",
  },
  {
    token: "6",
    reason: "ageing boundary in hours; forecast point count",
    citation: "src/domain/freshness.ts",
  },
  { token: "2", reason: "fresh boundary in hours", citation: "src/domain/freshness.ts" },
  { token: "1", reason: "ACH minimum; single-step count", citation: "src/contracts/indoor.ts" },
  {
    token: "4",
    reason: "maximum selectable journey modes; demo trip distance",
    citation: "src/contracts/journey.ts",
  },
  { token: "20", reason: "room dimension maximum in metres", citation: "src/contracts/indoor.ts" },
  { token: "0.5", reason: "room dimension minimum in metres", citation: "src/contracts/indoor.ts" },
  {
    token: "90",
    reason: "maximum anchor distance in minutes",
    citation: "src/contracts/journey.ts",
  },
  { token: "0.1", reason: "minimum journey distance in km", citation: "src/contracts/journey.ts" },
  { token: "100", reason: "maximum journey distance in km", citation: "src/contracts/journey.ts" },
  {
    token: "720",
    reason: "maximum stated journey duration in minutes",
    citation: "src/contracts/journey.ts",
  },
  { token: "10,000", reason: "maximum fare in INR", citation: "src/contracts/journey.ts" },
  {
    token: "4.9",
    reason: "documented starting air-change assumption",
    citation: "src/contracts/indoor.ts",
  },
  {
    token: "500",
    reason: "display ceiling of the band meter",
    citation: "src/features/today/air-quality-hero.tsx",
  },
  {
    token: "30",
    reason: "Open-Meteo response cache window in minutes",
    citation: "src/services/air-quality/open-meteo/cache.ts",
  },
  {
    token: "0",
    reason: "lower bound of a numeric field range",
    citation: "src/contracts/journey.ts",
  },
];

const ALLOWED_TOKENS = new Set(ALLOWED.map((entry) => entry.token));

const PLACEHOLDER = /\{[^{}]*\}/g;
const URL = /https?:\/\/[^\s)"]+/g;
const MONTHS =
  "January|February|March|April|May|June|July|August|September|October|November|December";
/**
 * Citation dates appear in more than one script ("25 November 2026", "25 नवंबर 2026"),
 * and a bare four-digit year is a publication year inside a citation. Neither is a
 * claim about air quality, so both are removed before tokenising.
 */
const CITATION_DATE = new RegExp(`\\b\\d{1,2}\\s+(?:${MONTHS}|[\\p{L}\\p{M}]+)\\s+\\d{4}\\b`, "gu");
const CITATION_YEAR = /\b(?:19|20)\d{2}\b/g;
const TOKEN = /\d+(?:,\d{3})*(?:\.\d+)?/g;

/** Tokens in a string after removing placeholders, URLs and citation dates. */
export function numericTokens(text: string): string[] {
  const stripped = text
    .replace(PLACEHOLDER, " ")
    .replace(URL, " ")
    .replace(CITATION_DATE, " ")
    .replace(CITATION_YEAR, " ");
  return [...stripped.matchAll(TOKEN)].map((match) => match[0]);
}

function unknownTokens(text: string): string[] {
  return numericTokens(text).filter((token) => !ALLOWED_TOKENS.has(token));
}

/** Scans rendered JSX text nodes in `.tsx` sources. */
export function scanSource(files: readonly { path: string; source: string }[]): Finding[] {
  const findings: Finding[] = [];

  for (const file of files) {
    const sourceFile = ts.createSourceFile(
      file.path,
      file.source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const push = (node: ts.Node, text: string) => {
      const unknown = unknownTokens(text);
      if (unknown.length === 0) return;
      const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
      findings.push({
        file: file.path,
        line: line + 1,
        rule: "rendered-number",
        detail: `"${unknown.join(", ")}" in rendered text: ${text.trim().slice(0, 80)}`,
      });
    };

    const walk = (node: ts.Node): void => {
      if (ts.isJsxText(node)) push(node, node.text);
      if (ts.isJsxExpression(node) && node.expression && ts.isStringLiteral(node.expression)) {
        push(node, node.expression.text);
      }
      ts.forEachChild(node, walk);
    };
    walk(sourceFile);
  }

  return findings;
}

/** Scans dictionary values: a digit must be allowlisted or a placeholder. */
export function scanCopy(files: readonly { path: string; source: string }[]): Finding[] {
  const findings: Finding[] = [];

  for (const file of files) {
    const parsed = JSON.parse(file.source) as Record<string, string>;
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value !== "string") continue;
      const unknown = unknownTokens(value);
      if (unknown.length === 0) continue;
      findings.push({
        file: file.path,
        line: lineOf(file.source, key),
        rule: "copy-number",
        detail: `${key}: "${unknown.join(", ")}"`,
      });
    }
  }

  return findings;
}

function lineOf(source: string, needle: string): number {
  const index = source.indexOf(`"${needle}"`);
  if (index < 0) return 0;
  return source.slice(0, index).split("\n").length;
}

interface FixtureFile {
  fixtureId?: unknown;
  basis?: unknown;
  generatedAt?: unknown;
  source?: { id?: unknown; licence?: unknown };
  limitations?: unknown;
}

/** Scans `data/` for the provenance that makes a number traceable. */
export function scanData(files: readonly { path: string; source: string }[]): Finding[] {
  const findings: Finding[] = [];

  for (const file of files) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(file.source);
    } catch {
      findings.push({
        file: file.path,
        line: 0,
        rule: "data-provenance",
        detail: "not valid JSON",
      });
      continue;
    }

    const record = parsed as Record<string, unknown>;

    if (file.path.includes("/fixtures/")) {
      if (file.path.endsWith("manifest.json")) {
        const entries = record.entries;
        if (!Array.isArray(entries) || entries.length === 0) {
          findings.push({
            file: file.path,
            line: 0,
            rule: "data-provenance",
            detail: "fixture manifest has no entries",
          });
        }
        for (const entry of (entries ?? []) as Record<string, unknown>[]) {
          for (const key of ["fixtureId", "basis", "licence", "sourceId"] as const) {
            if (typeof entry[key] !== "string" || entry[key] === "") {
              findings.push({
                file: file.path,
                line: 0,
                rule: "data-provenance",
                detail: `entry ${String(entry.fixtureId ?? "?")} is missing ${key}`,
              });
            }
          }
        }
        continue;
      }

      const fixture = parsed as FixtureFile;
      for (const key of ["fixtureId", "basis", "generatedAt", "limitations"] as const) {
        if (fixture[key] === undefined) {
          findings.push({
            file: file.path,
            line: 0,
            rule: "data-provenance",
            detail: `fixture is missing ${key}`,
          });
        }
      }
      if (typeof fixture.source?.id !== "string" || typeof fixture.source?.licence !== "string") {
        findings.push({
          file: file.path,
          line: 0,
          rule: "data-provenance",
          detail: "fixture is missing its source id or licence",
        });
      }
      continue;
    }

    if (file.path.includes("/reference/")) {
      const hasCitation =
        Array.isArray(record.sources) ||
        record.sizingSource !== undefined ||
        record.source !== undefined;
      if (!hasCitation) {
        findings.push({
          file: file.path,
          line: 0,
          rule: "data-provenance",
          detail: "reference file names no source",
        });
      }
    }
  }

  return findings;
}

/**
 * The planted examples used by `--self-test`. They are **strings in memory**: nothing
 * is written to disk, so the working tree can never carry a deliberately false claim.
 */
export const PLANTED = {
  source: [
    {
      path: "planted/clean.tsx",
      source: "export const A = () => <p>PM2.5 is {value} µg/m³ at {time}.</p>;",
    },
    {
      path: "planted/bad.tsx",
      source: "export const B = () => <p>PM2.5 is 92 µg/m³ right now.</p>;",
    },
  ],
  copy: [
    {
      path: "planted/clean.json",
      source: JSON.stringify({ "planted.value": "{value} µg/m³ at {time}" }),
    },
    {
      path: "planted/bad.json",
      source: JSON.stringify({ "planted.claim": "Air quality is 148 µg/m³ today." }),
    },
  ],
  data: [
    {
      path: "planted/fixtures/bad.json",
      source: JSON.stringify({ fixtureId: "x", generatedAt: "2026-01-01", limitations: [] }),
    },
  ],
};

export interface SelfTestResult {
  findings: Finding[];
  caught: { rendered: boolean; copy: boolean; data: boolean };
}

export function selfTest(): SelfTestResult {
  const sourceFindings = scanSource(PLANTED.source);
  const copyFindings = scanCopy(PLANTED.copy);
  const dataFindings = scanData(PLANTED.data);

  return {
    findings: [...sourceFindings, ...copyFindings, ...dataFindings],
    caught: {
      rendered: sourceFindings.some((finding) => finding.detail.includes("92")),
      copy: copyFindings.some((finding) => finding.detail.includes("148")),
      data: dataFindings.length > 0,
    },
  };
}

// --- real tree ---------------------------------------------------------------

const ROOT = process.cwd();

function walk(dir: string, test: (file: string) => boolean): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "node_modules" || entry === ".next" || entry === ".cache") continue;
      out.push(...walk(full, test));
    } else if (test(full)) {
      out.push(full);
    }
  }
  return out;
}

export function realTreeFindings(): Finding[] {
  const relative = (file: string) => path.relative(ROOT, file).split(path.sep).join("/");
  const sourceFiles = walk(path.join(ROOT, "src"), (file) => file.endsWith(".tsx")).map((file) => ({
    path: relative(file),
    source: readFileSync(file, "utf8"),
  }));
  const copyFiles = ["messages/en.json", "messages/hi.json"].map((file) => ({
    path: file,
    source: readFileSync(path.join(ROOT, file), "utf8"),
  }));
  const dataFiles = walk(path.join(ROOT, "data"), (file) => file.endsWith(".json")).map((file) => ({
    path: relative(file),
    source: readFileSync(file, "utf8"),
  }));

  // `app/**` holds page shells; they are scanned too so a literal there cannot slip in.
  const appFiles = walk(path.join(ROOT, "app"), (file) => file.endsWith(".tsx")).map((file) => ({
    path: relative(file),
    source: readFileSync(file, "utf8"),
  }));

  return [
    ...scanSource([...sourceFiles, ...appFiles]),
    ...scanCopy(copyFiles),
    ...scanData(dataFiles),
  ];
}

function format(finding: Finding): string {
  return `${finding.file}:${finding.line}  ${finding.rule}  ${finding.detail}`;
}

function main(): number {
  const mode = process.argv.includes("--self-test")
    ? "self-test"
    : process.argv.includes("--chain")
      ? "chain"
      : "scan";

  if (mode === "self-test") {
    const result = selfTest();
    const caughtAll = result.caught.rendered && result.caught.copy && result.caught.data;
    for (const finding of result.findings) console.log(format(finding));
    if (!caughtAll) {
      console.error("\nSELF-TEST BROKEN: a planted example was not detected.");
      return 2;
    }
    console.log(
      `\nplanted examples detected: rendered=${result.caught.rendered} copy=${result.caught.copy} data=${result.caught.data}`,
    );
    // The expected result of a negative test: exit 1 because the planted numbers fail.
    return 1;
  }

  const findings = realTreeFindings();
  for (const finding of findings) console.error(format(finding));
  if (findings.length > 0) {
    console.error(`\nHONESTY GATE FAILED: ${findings.length} untraceable numeric claim(s).`);
    return 1;
  }
  console.log(
    `HONESTY GATE PASSED: no untraceable numeric claim in ${countScanned()} scanned files.`,
  );

  if (mode === "chain") {
    const planted = selfTest();
    const caughtAll = planted.caught.rendered && planted.caught.copy && planted.caught.data;
    for (const finding of planted.findings) console.log(format(finding));
    if (!caughtAll) {
      console.error("\nSELF-TEST BROKEN: a planted example was not detected.");
      return 2;
    }
    console.log(
      "self-test exit: 1 (expected) — planted rendered, copy and data examples were all rejected",
    );
  }
  return 0;
}

function countScanned(): number {
  return (
    walk(path.join(ROOT, "src"), (file) => file.endsWith(".tsx")).length +
    walk(path.join(ROOT, "app"), (file) => file.endsWith(".tsx")).length +
    2 +
    walk(path.join(ROOT, "data"), (file) => file.endsWith(".json")).length
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main());
}
