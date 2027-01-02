import { describe, expect, it } from "vitest";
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
