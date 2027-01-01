import { PrismaClient } from "@prisma/client";
import { databaseAdapter, poolConfig } from "../src/server/db-connection";

/**
 * Read-only check that the app's database driver (Prisma 7 + node-postgres) reaches DATABASE_URL:
 * `npm run db:check:prod` / `db:check:staging`, or `npx tsx scripts/db-check.ts` for the local database.
 * It writes nothing and prints no credentials, host names or row contents.
 */
const mask = (text: string) => text.replace(/\/\/[^@\s]+@/g, "//***@").replace(/[\w.-]+\.(supabase\.(com|co)|amazonaws\.com)/g, "***");

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const parsed = new URL(url);
const config = poolConfig(url);
console.log(`target: port ${parsed.port || "default"}, parameters: ${[...parsed.searchParams.keys()].join(", ") || "none"}`);
console.log(`pool: max ${config.max ?? "10 (default)"}, connect timeout ${config.connectionTimeoutMillis} ms, tls ${JSON.stringify(config.ssl)}`);

const prisma = new PrismaClient({ adapter: databaseAdapter(url) });
const started = Date.now();
try {
  const one = await prisma.$queryRaw<{ ok: number }[]>`SELECT 1 AS ok`;
  console.log(`select 1: ${one[0]?.ok === 1 ? "ok" : "unexpected"} (${Date.now() - started} ms)`);

  const users = await prisma.user.count();
  console.log(`model query (user.count): ok, ${users > 0 ? "rows found" : "no rows"}`);

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"db-check"}))`;
    await tx.user.count();
  });
  console.log("interactive transaction with an advisory lock: ok");

  const parallel = await Promise.all(Array.from({ length: 8 }, () => prisma.$queryRaw<{ ok: number }[]>`SELECT 1 AS ok`));
  console.log(`8 parallel queries: ${parallel.every((rows) => rows[0]?.ok === 1) ? "ok" : "unexpected"}`);
  console.log("RESULT: OK");
} catch (error) {
  const e = error as { code?: string; message?: string; cause?: { code?: string; message?: string } };
  const cause = e.cause ? ` | cause: ${e.cause.code ?? ""} ${mask(String(e.cause.message ?? "")).slice(0, 200)}` : "";
  console.error(`RESULT: FAILED ${e.code ?? ""} ${mask(String(e.message ?? error)).slice(0, 400)}${cause}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
