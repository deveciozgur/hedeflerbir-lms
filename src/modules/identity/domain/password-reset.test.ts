import { describe, expect, it } from "vitest";
import { canRequestReset, tokenState } from "./password-reset";

describe("tokenState", () => {
  const now = new Date("2026-12-06T12:00:00Z");
  const later = new Date("2026-12-06T12:30:00Z");

  it("classifies tokens", () => {
    expect(tokenState(null, now)).toBe("missing");
    expect(tokenState({ expiresAt: later, usedAt: null }, now)).toBe("valid");
    expect(tokenState({ expiresAt: later, usedAt: now }, now)).toBe("used");
    expect(tokenState({ expiresAt: now, usedAt: null }, now)).toBe("expired");
  });

  it("reports a used token as used even after it expired", () => {
    expect(tokenState({ expiresAt: now, usedAt: now }, later)).toBe("used");
  });
});

describe("canRequestReset", () => {
  it("allows three requests per hour", () => {
    expect(canRequestReset(2)).toBe(true);
    expect(canRequestReset(3)).toBe(false);
  });
});
