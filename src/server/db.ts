import "server-only";
import { Prisma, PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

/**
 * A delete hit an `onDelete: Restrict` relation (history appeared between the guard and the delete).
 * Postgres reports RESTRICT as 23001, which Prisma 6 surfaces as an unknown request error; P2003 covers the
 * NO ACTION form. Callers turn it into the same refusal their guard gives.
 */
export const isRestrictViolation = (error: unknown): boolean =>
  (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") ||
  (error instanceof Prisma.PrismaClientUnknownRequestError && /23001|violates RESTRICT setting/.test(error.message));
