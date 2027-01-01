import "server-only";
import { Prisma, PrismaClient } from "@prisma/client";
import { databaseAdapter } from "./db-connection";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter: databaseAdapter(),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

/**
 * A delete hit an `onDelete: Restrict` relation (history appeared between the guard and the delete).
 * Postgres reports RESTRICT as 23001, which Prisma surfaces as an unknown request error; P2003 covers the
 * NO ACTION form. Callers turn it into the same refusal their guard gives.
 */
export const isRestrictViolation = (error: unknown): boolean =>
  (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") ||
  (error instanceof Prisma.PrismaClientUnknownRequestError && /23001|violates RESTRICT setting/.test(error.message));

/**
 * Serializes concurrent transactions on the given keys ("mentor:<id>", "team:<id>", "admins", ...) with Postgres
 * transaction-scoped advisory locks: released at commit or rollback, so they work behind PgBouncer's transaction
 * pooling. Keys are taken in sorted order, so two transactions locking overlapping sets can't deadlock.
 * Call it first inside `db.$transaction(async (tx) => ...)`, then re-check and write.
 */
export async function lockKeys(tx: Prisma.TransactionClient, ...keys: string[]): Promise<void> {
  for (const key of [...new Set(keys)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
  }
}
