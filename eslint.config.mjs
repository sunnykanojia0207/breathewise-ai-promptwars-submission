import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";

/**
 * Import laws from docs/ARCHITECTURE.md §2 — enforced, not documented-and-hoped.
 * `src/domain` stays importable: it is pure, isomorphic and the only place a
 * number is produced. IO lives in `src/services` and is server-only.
 */
const boundaryRules = {
  "no-restricted-imports": [
    "error",
    {
      patterns: [
        {
          group: ["@/services", "@/services/*"],
          message:
            "UI code must not import services directly. Call a route handler or a server data function.",
        },
        {
          group: ["node:fs", "node:fs/promises", "node:net", "node:child_process"],
          message:
            "No filesystem, socket or process access from UI code. Fetching belongs in src/services.",
        },
        {
          group: ["../../app/*", "../../../app/*"],
          message: "Route modules must not be imported by components.",
        },
      ],
    },
  ],
};

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  prettier,
  {
    ignores: [
      ".next/**",
      ".cache/**",
      "node_modules/**",
      "coverage/**",
      "playwright-report/**",
      "test-results/**",
      "next-env.d.ts",
    ],
  },
  {
    files: ["src/components/**/*.{ts,tsx}", "src/features/**/*.{ts,tsx}"],
    rules: boundaryRules,
  },
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  {
    files: ["scripts/**/*.ts", "tests/**/*.ts", "tests/**/*.tsx"],
    rules: { "no-console": "off" },
  },
];

export default eslintConfig;
