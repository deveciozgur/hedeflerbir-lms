/**
 * Brute-force guard for the credentials login: counts failed attempts per key
 * (e-mail, client IP) in a sliding window and locks the key once the limit is hit.
 * Pure and in-memory: one store per server process, which fits the single Node
 * process on Hostinger. A restart clears it, which only ever unlocks early.
 */

export const LOGIN_THROTTLE_WINDOW_MS = 15 * 60_000;

export const LOGIN_THROTTLE_LIMITS = {
  /** Failed attempts per e-mail address within the window. */
  email: 10,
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

export interface LoginThrottle {
  /** True while `key` has reached `limit` failures inside the window. */
  isLocked(key: string, limit: number): boolean;
  /** Records a failure; returns true when this failure is the one that locks the key. */
  recordFailure(key: string, limit: number): boolean;
  /** Forgets a key (after a successful login). */
  reset(key: string): void;
}

export function createLoginThrottle(options: { windowMs?: number; now?: () => number } = {}): LoginThrottle {
  const windowMs = options.windowMs ?? LOGIN_THROTTLE_WINDOW_MS;
  const now = options.now ?? Date.now;
  const failures = new Map<string, number[]>();

  const recent = (key: string): number[] => {
    const cutoff = now() - windowMs;
    const kept = (failures.get(key) ?? []).filter((at) => at > cutoff);
    if (kept.length) failures.set(key, kept);
    else failures.delete(key);
    return kept;
  };

  const prune = () => {
    for (const key of failures.keys()) recent(key);
    // Still too many: drop the oldest keys (Map keeps insertion order).
    for (const key of failures.keys()) {
      if (failures.size <= MAX_TRACKED_KEYS) break;
      failures.delete(key);
    }
  };

  return {
    isLocked: (key, limit) => recent(key).length >= limit,
    recordFailure(key, limit) {
      if (!failures.has(key) && failures.size >= MAX_TRACKED_KEYS) prune();
      const list = recent(key);
      list.push(now());
      failures.set(key, list);
      return list.length === limit;
    },
    reset: (key) => void failures.delete(key),
  };
}

/** "ayse.yilmaz@example.com" → "a***@example.com": enough to correlate logs, not a full address. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  return `${email[0]}***${email.slice(at)}`;
}
