import type { Portal, Role } from "./role";

/**
 * Demo accounts - single source of truth for prisma/seed.ts and the dev-only
 * "fill demo account" buttons on the login pages. Passwords are never stored here:
 * every demo account uses SEED_PASSWORD, falling back to DEFAULT_DEMO_PASSWORD.
 */
export const DEFAULT_DEMO_PASSWORD = "HedeflerBir2026!";

export interface DemoAccount {
  email: string;
  role: Role;
  /** Login page this account must use (experts share /expert-login). */
  portal: Portal;
  /** Button label, e.g. "Demo Admin Doldur". */
  label: string;
}

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { email: "admin@hedeflerbir.com", role: "ADMIN", portal: "student", label: "Demo Admin Doldur" },
  { email: "egitmen@hedeflerbir.com", role: "INSTRUCTOR", portal: "expert", label: "Demo Eğitmen Doldur" },
  { email: "mentor@hedeflerbir.com", role: "MENTOR", portal: "expert", label: "Demo Mentor Doldur" },
  { email: "ogrenci@hedeflerbir.com", role: "STUDENT", portal: "student", label: "Demo Öğrenci Doldur" },
];

/** The demo password for the given environment; callers pass `process.env` (domain code reads no globals). */
export const demoPassword = (env: Record<string, string | undefined>) =>
  env.SEED_PASSWORD?.trim() || DEFAULT_DEMO_PASSWORD;

const LOCAL_DB_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
const MIN_REMOTE_SEED_PASSWORD = 12;

/** True when the connection string points at this machine (local Postgres, PGlite via `prisma dev`, docker-compose). */
export function isLocalDatabaseUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    return LOCAL_DB_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * Why the seed must not run, or null when it may. Any database that isn't on this machine (Supabase) is treated
 * as production whatever NODE_ENV says: the seed needs SEED_ALLOW_PRODUCTION=true and a strong custom SEED_PASSWORD,
 * so the public default can never become a live admin password.
 */
export function seedRefusal(env: Record<string, string | undefined>): string | null {
  const remote = !isLocalDatabaseUrl(env.DATABASE_URL);
  if ((env.NODE_ENV === "production" || remote) && env.SEED_ALLOW_PRODUCTION !== "true") {
    return "Seed production veritabanında çalıştırılmadı: demo hesapların şifrelerini sıfırlar. Bilerek çalıştırmak için SEED_ALLOW_PRODUCTION=true verin.";
  }
  if (remote) {
    const password = env.SEED_PASSWORD?.trim() ?? "";
    if (!password || password === DEFAULT_DEMO_PASSWORD || password.length < MIN_REMOTE_SEED_PASSWORD) {
      return `Uzak veritabanında seed için en az ${MIN_REMOTE_SEED_PASSWORD} karakterlik, varsayılandan farklı bir SEED_PASSWORD gerekli.`;
    }
  }
  return null;
}
