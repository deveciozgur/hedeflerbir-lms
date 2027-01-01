import { PrismaPg } from "@prisma/adapter-pg";
import type { PoolConfig } from "pg";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
/** Connection-string parameters Prisma 6's engine understood; node-postgres doesn't, so they become pool options. */
const PRISMA_ONLY = ["connection_limit", "pool_timeout", "connect_timeout", "socket_timeout", "pgbouncer", "schema", "sslmode", "sslaccept"];

const seconds = (value: string | null): number | undefined => {
  if (value === null || value.trim() === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n * 1000 : undefined;
};

/**
 * node-postgres pool options for a `DATABASE_URL` written for Prisma 6, so the URLs already set in `.env`, CI and
 * hPanel keep their meaning under Prisma 7's driver adapter:
 * - `connection_limit` is the pool size (`prisma dev`'s PGlite needs 1).
 * - `pool_timeout` / `connect_timeout` (seconds, 0 = wait forever) are the connection timeout; default 10 s.
 * - TLS: `sslmode=disable` turns it off; a database on this machine gets none unless asked. Every other database is
 *   reached over TLS. The certificate is verified only with `sslaccept=strict` or `sslmode=verify-full`: Supabase's
 *   pooler presents a certificate Node doesn't trust by default, which Prisma 6 accepted too.
 * - `pgbouncer` needs no option: the adapter sends no named prepared statements.
 */
export function poolConfig(databaseUrl: string): PoolConfig & { schema?: string } {
  const url = new URL(databaseUrl);
  const param = (name: string) => url.searchParams.get(name);

  const limit = Number(param("connection_limit"));
  const timeouts = [seconds(param("pool_timeout")), seconds(param("connect_timeout"))].filter((ms): ms is number => ms !== undefined);
  const sslmode = param("sslmode");
  const local = LOCAL_HOSTS.has(url.hostname);
  const tls = sslmode ? sslmode !== "disable" : !local;
  const strict = param("sslaccept") === "strict" || sslmode === "verify-full";
  const schema = param("schema");

  for (const name of PRISMA_ONLY) url.searchParams.delete(name);

  return {
    connectionString: url.toString(),
    ...(Number.isInteger(limit) && limit > 0 ? { max: limit } : {}),
    connectionTimeoutMillis: timeouts.length > 0 ? Math.max(...timeouts) : 10_000,
    idleTimeoutMillis: 300_000,
    ssl: tls ? { rejectUnauthorized: strict } : false,
    ...(schema && schema !== "public" ? { schema } : {}),
  };
}

/** Prisma 7 driver adapter for `DATABASE_URL`. Shared by the app (`db.ts`) and the seed, which can't import `server-only`. */
export function databaseAdapter(databaseUrl = process.env.DATABASE_URL): PrismaPg {
  if (!databaseUrl) throw new Error("DATABASE_URL is not set.");
  const { schema, ...pool } = poolConfig(databaseUrl);
  return new PrismaPg(pool, schema ? { schema } : undefined);
}
