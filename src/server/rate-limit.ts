import "server-only";
import { createLoginThrottle, type LoginThrottle } from "@/modules/identity/domain/login-throttle";

/**
 * Requests per key inside a window, counted in memory per process like the login throttle (one Node process on
 * Hostinger). Generous for people, a ceiling for scripts and floods.
 */
export const RATE_LIMITS = {
  /** New conversations, replies and support tickets, per user. */
  message: { limit: 30, windowMs: 10 * 60_000 },
  /** Assignment submissions and avatar uploads, per user. */
  upload: { limit: 20, windowMs: 10 * 60_000 },
  /** Report files, per admin. */
  export: { limit: 30, windowMs: 10 * 60_000 },
  /** Public certificate PDFs, per client IP. */
  certificate: { limit: 20, windowMs: 60_000 },
} as const;

export type RateLimitKind = keyof typeof RATE_LIMITS;

export const RATE_LIMITED_MESSAGE = "Kısa sürede çok fazla istek gönderildi. Lütfen birkaç dakika sonra tekrar deneyin.";

const globalForLimits = globalThis as unknown as { rateLimits?: Map<RateLimitKind, LoginThrottle> };
const stores = (globalForLimits.rateLimits ??= new Map());

/**
 * Counts one request for `key` and says whether it is over the limit (then it isn't counted). A null key (no
 * client IP) is never limited, so a missing proxy header can't lock everyone into one bucket.
 */
export function rateLimited(kind: RateLimitKind, key: string | null): boolean {
  if (!key) return false;
  const { limit, windowMs } = RATE_LIMITS[kind];
  let store = stores.get(kind);
  if (!store) stores.set(kind, (store = createLoginThrottle({ windowMs })));
  return !store.attempt([{ key, limit }]).allowed;
}

/** Seconds a client should wait, for the `Retry-After` header. */
export const retryAfter = (kind: RateLimitKind) => String(Math.ceil(RATE_LIMITS[kind].windowMs / 1000));
