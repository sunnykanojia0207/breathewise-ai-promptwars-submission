import { NextResponse, type NextRequest } from "next/server";

const isDev = process.env.NODE_ENV === "development";

/**
 * Builds the per-request Content-Security-Policy (docs/SECURITY.md §3).
 *
 * Every directive the application relied on before nonces is preserved exactly:
 * `default-src 'self'`, `base-uri 'none'`, `frame-ancestors 'none'`,
 * `object-src 'none'`, `connect-src 'self'`, `img-src 'self' data:`,
 * `font-src 'self'`, `form-action 'self'`, and `style-src` is untouched.
 *
 * `script-src` now allows exactly one script family instead of an inline
 * blanket: framework scripts carrying `nonce-<value>` plus anything they load
 * (`'strict-dynamic'`). `'unsafe-eval'` and `'unsafe-inline'` remain
 * development-only, where React's dev runtime requires them; production has
 * neither.
 */
export function buildCsp(nonce: string): string {
  return [
    "default-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "img-src 'self' data:",
    "font-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    [
      `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
      isDev ? "'unsafe-eval' 'unsafe-inline'" : "",
    ]
      .filter(Boolean)
      .join(" "),
    "connect-src 'self'",
    "object-src 'none'",
  ].join("; ");
}

/**
 * A fresh, unpredictable nonce per request: 128 bits from the platform CSPRNG,
 * base64-encoded so it matches the `'nonce-<base64-value>'` grammar.
 *
 * A nonce is never reused, never derived from the URL, and never derived from
 * anything the client sends.
 */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/**
 * Next.js 16 proxy (the App Router replacement for middleware).
 *
 * The nonce reaches Next.js through the request `Content-Security-Policy`
 * header: the framework parses `'nonce-{value}'` out of it and stamps that
 * value onto the scripts it renders, and onto the inline scripts and styles it
 * generates. The same policy is returned on the response so the browser
 * enforces it.
 */
export function proxy(request: NextRequest): NextResponse {
  const nonce = createNonce();
  const csp = buildCsp(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  /**
   * Documents and API responses get a nonce; immutable build assets under
   * `/_next/static` and `/_next/image` do not need one and are skipped so the
   * proxy stays off the hot path for them.
   */
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
