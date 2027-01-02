import { contentSecurityPolicy } from "./csp";

/**
 * Response headers for `headers()` in next.config.ts. They live here, not in the config, so tests can import them:
 * Hostinger replaces next.config.ts with a wrapper during its build, and a test importing it fails the type check.
 */
export function securityHeaderRules(dev: boolean) {
  return [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
      ],
    },
    // Pages get a nonce-based CSP per request from the proxy (src/lib/csp.ts); route handlers serve
    // JSON, files and PDFs and keep the policy without a nonce.
    { source: "/api/:path*", headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy({ dev }) }] },
    // The grading desk shows a submitted PDF in a frame on our own page; everything else stays unframeable.
    // A later rule wins over an earlier one with the same header.
    {
      source: "/api/files/submissions/:submissionId",
      has: [{ type: "query" as const, key: "inline", value: "1" }],
      headers: [
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Content-Security-Policy", value: contentSecurityPolicy({ dev, frameable: true }) },
      ],
    },
  ];
}
