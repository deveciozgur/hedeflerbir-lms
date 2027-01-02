import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { contentSecurityPolicy, createNonce } from "./csp";

describe("contentSecurityPolicy", () => {
  it("allows only nonce-carrying scripts on pages", () => {
    const csp = contentSecurityPolicy({ nonce: "abc", dev: false });
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic';");
    expect(csp.split("; ").find((d) => d.startsWith("script-src"))).not.toContain("unsafe");
  });

  it("adds eval and websockets only in development", () => {
    expect(contentSecurityPolicy({ nonce: "n", dev: true })).toContain("'unsafe-eval'");
    expect(contentSecurityPolicy({ nonce: "n", dev: false })).not.toContain("unsafe-eval");
  });

  it("lets only our own pages frame a response, and only when asked to", () => {
    expect(contentSecurityPolicy({ dev: false })).toContain("frame-ancestors 'none'");
    expect(contentSecurityPolicy({ dev: false, frameable: true })).toContain("frame-ancestors 'self'");
  });

  it("creates a different nonce each time", () => {
    const a = createNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(createNonce()).not.toBe(a);
  });
});

describe("framing headers in next.config.ts", () => {
  it("opens only the inline submission preview, after the rules that close everything", async () => {
    const rules = await nextConfig.headers!();
    const valuesOf = (rule: (typeof rules)[number]) => rule.headers.filter((h) => h.key === "X-Frame-Options" || h.key === "Content-Security-Policy").map((h) => h.value);
    const open = rules.filter((rule) => valuesOf(rule).some((v) => v === "SAMEORIGIN" || v.includes("frame-ancestors 'self'")));

    expect(open).toHaveLength(1);
    expect(open[0]).toBe(rules.at(-1)); // the last matching rule wins
    expect(open[0]).toMatchObject({ source: "/api/files/submissions/:submissionId", has: [{ type: "query", key: "inline", value: "1" }] });
    expect(valuesOf(open[0]!)).toHaveLength(2); // both headers, or the browser still refuses
  });
});
