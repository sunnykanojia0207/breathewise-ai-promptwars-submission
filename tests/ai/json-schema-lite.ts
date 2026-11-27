/**
 * A deliberately small JSON-Schema interpreter.
 *
 * The AI contracts keep two independent descriptions of every answer: a Zod
 * schema (runtime) and a hand-written JSON-Schema mirror (the contract as a
 * document). To prove they agree, the parity test needs to *interpret* the mirror
 * rather than compare objects with themselves — this file does that, and only for
 * the keywords those mirrors actually use.
 *
 * Unsupported keywords throw, so a mirror that grows a new keyword fails loudly
 * instead of being silently ignored.
 */

type Json = Record<string, unknown>;

const SUPPORTED = new Set([
  "type",
  "anyOf",
  "additionalProperties",
  "required",
  "properties",
  "minLength",
  "maxLength",
  "pattern",
  "enum",
  "minItems",
  "maxItems",
  "uniqueItems",
  "items",
  "minimum",
  "maximum",
]);

function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  return typeof value;
}

function matchesType(expected: string, value: unknown): boolean {
  const actual = typeOf(value);
  if (expected === "number") return actual === "number" || actual === "integer";
  if (expected === "integer") return actual === "integer";
  return actual === expected;
}

export function validate(schema: unknown, value: unknown, path = "$"): string[] {
  if (schema === null || typeof schema !== "object") throw new Error(`not a schema at ${path}`);
  const node = schema as Json;
  for (const key of Object.keys(node)) {
    if (!SUPPORTED.has(key)) throw new Error(`unsupported JSON-Schema keyword "${key}" at ${path}`);
  }

  const errors: string[] = [];

  if (Array.isArray(node.anyOf)) {
    const branches = node.anyOf.map((branch) => validate(branch, value, path));
    if (!branches.some((branch) => branch.length === 0)) {
      errors.push(`${path}: no anyOf branch matched`);
    }
    return errors;
  }

  if (typeof node.type === "string" && !matchesType(node.type, value)) {
    return [`${path}: expected ${node.type}`];
  }

  if (Array.isArray(node.enum) && !node.enum.includes(value)) {
    errors.push(`${path}: not in enum`);
  }

  if (typeof value === "string") {
    if (typeof node.minLength === "number" && value.length < node.minLength) {
      errors.push(`${path}: shorter than ${node.minLength}`);
    }
    if (typeof node.maxLength === "number" && value.length > node.maxLength) {
      errors.push(`${path}: longer than ${node.maxLength}`);
    }
    if (typeof node.pattern === "string" && !new RegExp(node.pattern).test(value)) {
      errors.push(`${path}: does not match pattern`);
    }
  }

  if (typeof value === "number") {
    if (typeof node.minimum === "number" && value < node.minimum)
      errors.push(`${path}: below minimum`);
    if (typeof node.maximum === "number" && value > node.maximum)
      errors.push(`${path}: above maximum`);
  }

  if (Array.isArray(value)) {
    if (typeof node.minItems === "number" && value.length < node.minItems) {
      errors.push(`${path}: fewer than ${node.minItems} items`);
    }
    if (typeof node.maxItems === "number" && value.length > node.maxItems) {
      errors.push(`${path}: more than ${node.maxItems} items`);
    }
    if (node.uniqueItems === true) {
      const seen = new Set(value.map((entry) => JSON.stringify(entry)));
      if (seen.size !== value.length) errors.push(`${path}: duplicate items`);
    }
    if (node.items !== undefined) {
      value.forEach((entry, index) => {
        errors.push(...validate(node.items, entry, `${path}[${index}]`));
      });
    }
  }

  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    const properties = (node.properties ?? {}) as Record<string, unknown>;
    for (const key of (node.required ?? []) as string[]) {
      if (!(key in record)) errors.push(`${path}: missing ${key}`);
    }
    if (node.additionalProperties === false) {
      for (const key of Object.keys(record)) {
        if (!(key in properties)) errors.push(`${path}: unexpected ${key}`);
      }
    }
    for (const [key, child] of Object.entries(properties)) {
      if (key in record) errors.push(...validate(child, record[key], `${path}.${key}`));
    }
  }

  return errors;
}
