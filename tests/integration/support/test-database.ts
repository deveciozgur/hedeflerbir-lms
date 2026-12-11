import { isLocalDatabaseUrl } from "@/modules/identity/domain/demo-accounts";

/**
 * The integration suite truncates every table, so it only ever runs against TEST_DATABASE_URL, which must point at
 * this machine (CI's throwaway Postgres is localhost too) and differ from DATABASE_URL (the dev database).
 */
export function testDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const url = env.TEST_DATABASE_URL?.trim();
  if (!url) throw new Error("TEST_DATABASE_URL is not set: see README \"Integration tests\".");
  if (!isLocalDatabaseUrl(url)) throw new Error("TEST_DATABASE_URL must point at a database on this machine.");
  if (env.DATABASE_URL && sameDatabase(env.DATABASE_URL, url)) throw new Error("TEST_DATABASE_URL must not be the dev database (DATABASE_URL).");
  return url;
}

const sameDatabase = (a: string, b: string) => {
  const key = (u: string) => {
    const p = new URL(u);
    return `${p.hostname}:${p.port}${p.pathname}`;
  };
  try {
    return key(a) === key(b);
  } catch {
    return a === b;
  }
};

/** Prisma's query connection: PGlite (`prisma dev`) needs a single connection and no prepared statements. */
export function queryUrl(url: string): string {
  const u = new URL(url);
  if (!u.searchParams.has("connection_limit")) u.searchParams.set("connection_limit", "1");
  if (!u.searchParams.has("pgbouncer")) u.searchParams.set("pgbouncer", "true");
  return u.toString();
}
