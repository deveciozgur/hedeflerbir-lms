import { describe, expect, it } from "vitest";
import { LOGIN_THROTTLE_LIMITS, createLoginThrottle, maskEmail } from "./login-throttle";

describe("createLoginThrottle", () => {
  const setup = () => {
    let clock = 0;
    const throttle = createLoginThrottle({ windowMs: 1_000, now: () => clock });
    return { throttle, tick: (ms: number) => (clock += ms) };
  };

  it("locks a key exactly when the limit is reached and reports that failure", () => {
    const { throttle } = setup();
    expect(throttle.recordFailure("email:a", 3)).toBe(false);
    expect(throttle.recordFailure("email:a", 3)).toBe(false);
    expect(throttle.isLocked("email:a", 3)).toBe(false);
    expect(throttle.recordFailure("email:a", 3)).toBe(true);
    expect(throttle.isLocked("email:a", 3)).toBe(true);
    expect(throttle.isLocked("email:b", 3)).toBe(false);
  });

  it("unlocks once failures slide out of the window", () => {
    const { throttle, tick } = setup();
    for (let i = 0; i < 3; i++) throttle.recordFailure("k", 3);
    tick(999);
    expect(throttle.isLocked("k", 3)).toBe(true);
    tick(2);
    expect(throttle.isLocked("k", 3)).toBe(false);
  });

  it("forgets a key on reset (successful login)", () => {
    const { throttle } = setup();
    throttle.recordFailure("k", 2);
    throttle.reset("k");
    expect(throttle.recordFailure("k", 2)).toBe(false);
  });
});

describe("password change throttle", () => {
  it("locks the profile password change on the 5th wrong current password, separately from the login keys", () => {
    const throttle = createLoginThrottle({ now: () => 0 });
    const limit = LOGIN_THROTTLE_LIMITS.passwordChange;
    for (let i = 1; i < limit; i++) expect(throttle.recordFailure("password-change:u1", limit)).toBe(false);
    expect(throttle.recordFailure("password-change:u1", limit)).toBe(true);
    expect(throttle.isLocked("password-change:u1", limit)).toBe(true);
    expect(throttle.isLocked("email:u1@ornek.com", LOGIN_THROTTLE_LIMITS.email)).toBe(false);
  });
});

describe("maskEmail", () => {
  it("keeps the first letter and the domain only", () => {
    expect(maskEmail("ayse.kaya@ornek.com")).toBe("a***@ornek.com");
    expect(maskEmail("not-an-email")).toBe("***");
  });
});

describe("password reset request throttle", () => {
  it("accepts 10 requests per client IP, then refuses until the window passes", () => {
    let clock = 0;
    const throttle = createLoginThrottle({ now: () => clock });
    const key = "reset-request:203.0.113.7";
    const limit = LOGIN_THROTTLE_LIMITS.resetRequestIp;
    for (let i = 1; i < limit; i++) expect(throttle.recordFailure(key, limit)).toBe(false);
    expect(throttle.recordFailure(key, limit)).toBe(true);
    expect(throttle.isLocked(key, limit)).toBe(true);
    expect(throttle.isLocked("reset-request:198.51.100.1", limit)).toBe(false);
    clock += 15 * 60_000 + 1;
    expect(throttle.isLocked(key, limit)).toBe(false);
  });
});
