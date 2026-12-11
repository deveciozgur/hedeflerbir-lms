import { describe, expect, it } from "vitest";
import { LOGIN_THROTTLE_LIMITS, clientIpFrom, createLoginThrottle, forwardedChain, forwardedDiagnostics, loginThrottleRules, maskEmail, maskEmailsIn, parseTrustedHops } from "./login-throttle";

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

describe("attempt / forgive", () => {
  const rules = (email: string, ip: string | null) => loginThrottleRules(email, ip);

  it("counts parallel attempts before any of them finishes, so a burst can't exceed the limit", () => {
    const throttle = createLoginThrottle({ now: () => 0 });
    const burst = Array.from({ length: 25 }, () => throttle.attempt(rules("a@ornek.com", "203.0.113.7")));
    expect(burst.filter((a) => a.allowed)).toHaveLength(LOGIN_THROTTLE_LIMITS.emailIp);
    expect(burst[LOGIN_THROTTLE_LIMITS.emailIp - 1]?.locked.map((r) => r.key)).toEqual(["email-ip:a@ornek.com|203.0.113.7"]);
  });

  it("records nothing for a refused attempt", () => {
    const throttle = createLoginThrottle({ now: () => 0 });
    for (let i = 0; i < LOGIN_THROTTLE_LIMITS.emailIp; i++) throttle.attempt(rules("a@ornek.com", "203.0.113.7"));
    throttle.attempt(rules("a@ornek.com", "203.0.113.7"));
    // Only the 10 allowed attempts reached the e-mail-wide and IP counters.
    expect(throttle.isLocked("ip:203.0.113.7", LOGIN_THROTTLE_LIMITS.emailIp + 1)).toBe(false);
  });

  it("gives an attempt back with forgive (a right password is not a failure)", () => {
    const throttle = createLoginThrottle({ now: () => 0 });
    const keys = rules("a@ornek.com", "203.0.113.7");
    for (let i = 0; i < 20; i++) {
      expect(throttle.attempt(keys).allowed).toBe(true);
      keys.forEach((rule) => throttle.forgive(rule.key));
    }
  });

  it("locks one address from one IP without locking it from another IP", () => {
    const throttle = createLoginThrottle({ now: () => 0 });
    for (let i = 0; i < LOGIN_THROTTLE_LIMITS.emailIp; i++) throttle.attempt(rules("a@ornek.com", "203.0.113.7"));
    expect(throttle.attempt(rules("a@ornek.com", "203.0.113.7")).allowed).toBe(false);
    expect(throttle.attempt(rules("a@ornek.com", "198.51.100.1")).allowed).toBe(true);
  });

  it("still locks an address guessed from many IPs once the e-mail-wide limit is hit", () => {
    const throttle = createLoginThrottle({ now: () => 0 });
    for (let i = 0; i < LOGIN_THROTTLE_LIMITS.email; i++) throttle.attempt(rules("a@ornek.com", `10.0.0.${i}`));
    expect(throttle.attempt(rules("a@ornek.com", "198.51.100.1")).allowed).toBe(false);
    expect(throttle.attempt(rules("b@ornek.com", "198.51.100.1")).allowed).toBe(true);
  });

  it("keeps an active lockout when a flood of new keys fills the store", () => {
    const throttle = createLoginThrottle({ now: () => 0, maxKeys: 50 });
    for (let i = 0; i < 3; i++) throttle.recordFailure("email:victim", 3);
    for (let i = 0; i < 500; i++) throttle.recordFailure(`ip:spoofed-${i}`, 30);
    expect(throttle.isLocked("email:victim", 3)).toBe(true);
  });
});

describe("clientIpFrom", () => {
  const forwardedFor = "1.2.3.4, 198.51.100.9, 203.0.113.1";

  it("takes the entry our own proxies saw when the hop count is configured", () => {
    expect(clientIpFrom({ forwardedFor }, 1)).toBe("203.0.113.1");
    expect(clientIpFrom({ forwardedFor }, 2)).toBe("198.51.100.9");
    expect(clientIpFrom({ forwardedFor: "198.51.100.9" }, 3)).toBe("198.51.100.9");
  });

  it("prefers X-Real-IP (set by the proxy) over a forwarded chain the client can prefix", () => {
    expect(clientIpFrom({ forwardedFor, realIp: " 198.51.100.9 " })).toBe("198.51.100.9");
    expect(clientIpFrom({ forwardedFor: " , ", realIp: "192.0.2.5" })).toBe("192.0.2.5");
  });

  it("lets a configured hop count win over X-Real-IP", () => {
    expect(clientIpFrom({ forwardedFor, realIp: "192.0.2.5" }, 1)).toBe("203.0.113.1");
  });

  it("falls back to the left-most entry without X-Real-IP", () => {
    expect(clientIpFrom({ forwardedFor })).toBe("1.2.3.4");
    expect(clientIpFrom({})).toBeNull();
  });

  it("accepts TRUSTED_PROXY_HOPS from 1 to 5 only", () => {
    expect(parseTrustedHops("2")).toBe(2);
    expect(parseTrustedHops(undefined)).toBeUndefined();
    expect(parseTrustedHops("0")).toBeUndefined();
    expect(parseTrustedHops("x")).toBeUndefined();
    expect(parseTrustedHops("9")).toBeUndefined();
    expect(forwardedChain("a, ,b")).toEqual(["a", "b"]);
  });
});

describe("forwardedDiagnostics", () => {
  it("reports the chain length and where each client-IP header sits in it, never the addresses", () => {
    const headers: Record<string, string> = { "x-forwarded-for": "192.0.2.1, 198.51.100.9, 203.0.113.1", "x-real-ip": "198.51.100.9", "true-client-ip": "10.9.9.9" };
    const result = forwardedDiagnostics((name) => headers[name]);
    expect(result).toEqual({ hops: 3, ipHeaders: { "x-real-ip": 1, "true-client-ip": -1 } });
    expect(JSON.stringify(result)).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
  });

  it("is empty without proxy headers", () => {
    expect(forwardedDiagnostics(() => null)).toEqual({ hops: 0, ipHeaders: {} });
  });
});

describe("maskEmailsIn", () => {
  it("masks every address in a provider error, leaving the rest", () => {
    expect(maskEmailsIn("550 5.1.1 <ayse.kaya@ornek.com>: Recipient rejected; from noreply@hedeflerbir.com")).toBe(
      "550 5.1.1 <a***@ornek.com>: Recipient rejected; from n***@hedeflerbir.com",
    );
    expect(maskEmailsIn("connect ECONNREFUSED 127.0.0.1:2599")).toBe("connect ECONNREFUSED 127.0.0.1:2599");
  });
});
