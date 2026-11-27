import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Security headers live here so there is exactly one place to audit them
 * (docs/SECURITY.md §3).
 *
 * `Content-Security-Policy` is deliberately NOT set here: it carries a
 * per-request nonce and is therefore owned by `proxy.ts`, which builds it from
 * the full directive list on every request. Static headers cannot hold a
 * per-request value.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "geolocation=(), camera=(), microphone=()",
  },
  ...(isDev
    ? []
    : [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ]),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Playwright talks to 127.0.0.1 while Next binds localhost; without this the
  // dev server blocks its own client chunks and nothing hydrates.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  poweredByHeader: false,
  // No dev overlay badge: it occupies the sidebar footer and would appear in QA screenshots.
  devIndicators: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
