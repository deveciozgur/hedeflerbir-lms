/**
 * Brute-force guard for the credentials login: counts attempts per key (e-mail + IP,
 * e-mail, client IP) in a sliding window and locks the key once the limit is hit.
 * Attempts are reserved synchronously before any await (`attempt`), so parallel
 * requests can't all pass the check while the first password hash compare is still running;
 * an attempt that turns out not to be a failure is given back (`forgive`).
 * Pure and in-memory: one store per server process, which fits the single Node
 * process on Hostinger. A restart clears it, which only ever unlocks early.
 */

export const LOGIN_THROTTLE_WINDOW_MS = 15 * 60_000;

export const LOGIN_THROTTLE_LIMITS = {
  /** Failed attempts per e-mail address from one client IP within the window. */
  emailIp: 10,
  /**
   * Failed attempts per e-mail address from all IPs together: bounds a guessing attack spread over many IPs,
   * and is high enough that locking someone out of their own account takes a sustained effort.
   */
  email: 50,
  /** Failed attempts per client IP within the window (covers trying many addresses). */
  ip: 30,
  /** Wrong "current password" entries per signed-in account on the profile page (a stolen session guessing the password). */
  passwordChange: 5,
  /** "Şifremi unuttum" requests per client IP (one person trying many addresses floods inboxes and the mail server). */
  resetRequestIp: 10,
} as const;

export const LOGIN_LOCKED_MESSAGE = "Çok fazla başarısız giriş denemesi. Lütfen 15 dakika sonra tekrar deneyin.";

export const RESET_REQUESTS_LOCKED_MESSAGE = "Çok fazla şifre sıfırlama isteği gönderildi. Lütfen 15 dakika sonra tekrar deneyin.";

export const PASSWORD_CHANGE_LOCKED_MESSAGE = "Mevcut şifre çok kez hatalı girildi. Lütfen 15 dakika sonra tekrar deneyin.";

/** Hard cap on tracked keys so a flood of random keys cannot grow memory without bound. */
const MAX_TRACKED_KEYS = 10_000;

export interface ThrottleRule {
  key: string;
  limit: number;
}

export interface ThrottleAttempt {
  /** False when one of the keys was already locked; nothing was recorded then. */
  allowed: boolean;
  /** Rules this attempt locked (it was the limit-th one), for the `auth.login_locked` audit event. */
  locked: ThrottleRule[];
}

export interface LoginThrottle {
  /** True while `key` has reached `limit` attempts inside the window. */
  isLocked(key: string, limit: number): boolean;
  /**
   * Checks every rule and, when none is locked, records one attempt on each, in one synchronous step:
   * call it before the first await so concurrent requests are counted before they run.
   */
  attempt(rules: readonly ThrottleRule[]): ThrottleAttempt;
  /** Gives back the newest attempt on `key` (the request turned out not to be a failure). */
  forgive(key: string): void;
  /** Records a failure; returns true when this failure is the one that locks the key. */
  recordFailure(key: string, limit: number): boolean;
  /** Forgets a key (after a successful login). */
  reset(key: string): void;
}

interface Entry {
  times: number[];
  limit: number;
}

export function createLoginThrottle(options: { windowMs?: number; now?: () => number; maxKeys?: number } = {}): LoginThrottle {
  const windowMs = options.windowMs ?? LOGIN_THROTTLE_WINDOW_MS;
  const now = options.now ?? Date.now;
  const maxKeys = options.maxKeys ?? MAX_TRACKED_KEYS;
  const entries = new Map<string, Entry>();

  const recent = (key: string): number[] => {
    const entry = entries.get(key);
    if (!entry) return [];
    const cutoff = now() - windowMs;
    entry.times = entry.times.filter((at) => at > cutoff);
    if (!entry.times.length) entries.delete(key);
    return entry.times;
  };

  const locked = (key: string, limit: number) => recent(key).length >= limit;

  const prune = () => {
    for (const key of [...entries.keys()]) recent(key);
    // Still too many: drop the oldest keys (Map keeps insertion order), unlocked ones first, so a flood of
    // new keys can't evict an active lockout.
    for (const pass of ["unlocked", "any"] as const) {
      for (const [key, entry] of entries) {
        if (entries.size < maxKeys) return;
        if (pass === "unlocked" && entry.times.length >= entry.limit) continue;
        entries.delete(key);
      }
    }
  };

  const record = (key: string, limit: number): boolean => {
    if (!entries.has(key) && entries.size >= maxKeys) prune();
    const times = recent(key);
    times.push(now());
    entries.set(key, { times, limit });
    return times.length === limit;
  };

  return {
    isLocked: locked,
    attempt(rules) {
      if (rules.some((rule) => locked(rule.key, rule.limit))) return { allowed: false, locked: [] };
      return { allowed: true, locked: rules.filter((rule) => record(rule.key, rule.limit)) };
    },
    forgive(key) {
      const times = recent(key);
      times.pop();
      if (!times.length) entries.delete(key);
    },
    recordFailure: record,
    reset: (key) => void entries.delete(key),
  };
}

/**
 * The client IP from the proxy headers, in this order:
 * 1. `TRUSTED_PROXY_HOPS` set: the `X-Forwarded-For` entry our last `trustedHops` proxies received the request from.
 * 2. `X-Real-IP`. On Hostinger the proxy sets it to the real client and overwrites a value the client sends
 *    (measured live on 11 Dec 2026), while `X-Forwarded-For` keeps whatever the client put in front.
 * 3. The left-most `X-Forwarded-For` entry, which the client can set itself (hosts with neither of the above).
 */
export function clientIpFrom(headers: { forwardedFor?: string | null; realIp?: string | null }, trustedHops?: number): string | null {
  const chain = forwardedChain(headers.forwardedFor);
  if (trustedHops && trustedHops > 0 && chain.length) return chain[Math.max(0, chain.length - trustedHops)] ?? null;
  return headers.realIp?.trim() || chain[0] || null;
}

/** The non-empty `X-Forwarded-For` entries, in order. */
export function forwardedChain(forwardedFor: string | null | undefined): string[] {
  return (forwardedFor ?? "").split(",").map((part) => part.trim()).filter(Boolean);
}

/** Parses `TRUSTED_PROXY_HOPS`: a whole number from 1 to 5, otherwise undefined (left-most entry). */
export function parseTrustedHops(value: string | undefined): number | undefined {
  const hops = Number(value?.trim());
  return Number.isInteger(hops) && hops >= 1 && hops <= 5 ? hops : undefined;
}

/** The three login keys for one attempt (the IP ones only when the IP is known). */
export function loginThrottleRules(email: string, ip: string | null): ThrottleRule[] {
  const address = email.toLowerCase();
  return [
    { key: `email:${address}`, limit: LOGIN_THROTTLE_LIMITS.email },
    ...(ip
      ? [
          { key: `email-ip:${address}|${ip}`, limit: LOGIN_THROTTLE_LIMITS.emailIp },
          { key: `ip:${ip}`, limit: LOGIN_THROTTLE_LIMITS.ip },
        ]
      : []),
  ];
}

/** "ayse.yilmaz@example.com" → "a***@example.com": enough to correlate logs, not a full address. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  return `${email[0]}***${email.slice(at)}`;
}

/** Masks every e-mail address inside free text (provider error messages often quote the recipient). */
export function maskEmailsIn(text: string): string {
  return text.replace(/[^\s<>"'(),;:]+@[^\s<>"'(),;:]+\.[A-Za-z]{2,}/g, (address) => maskEmail(address));
}

/** Single-address headers a proxy or CDN may set with the client IP. */
export const CLIENT_IP_HEADERS = ["x-real-ip", "true-client-ip", "x-client-ip", "cf-connecting-ip", "x-original-forwarded-for"] as const;

/**
 * Where each client-IP header's value sits in the `X-Forwarded-For` chain (-1: not in it), for the failed-login
 * audit entry. Positions only, never addresses (KVKK): with a few test requests that is enough to tell which
 * header our proxies set and which `TRUSTED_PROXY_HOPS` picks the same entry.
 */
export function forwardedDiagnostics(get: (name: string) => string | null | undefined): { hops: number; ipHeaders: Record<string, number> } {
  const chain = forwardedChain(get("x-forwarded-for"));
  const ipHeaders: Record<string, number> = {};
  for (const name of CLIENT_IP_HEADERS) {
    const value = get(name)?.trim();
    if (value) ipHeaders[name] = chain.indexOf(value);
  }
  return { hops: chain.length, ipHeaders };
}
