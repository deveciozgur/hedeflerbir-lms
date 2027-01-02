import { existsSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadEnvFile } from "node:process";
import { afterAll, beforeAll, vi } from "vitest";
import type * as NextServer from "next/server";
import type * as Email from "@/server/email";
import { queryUrl, testDatabaseUrl } from "./test-database";

// Before any app module is imported: the Prisma client reads DATABASE_URL when `@/server/db` loads.
if (existsSync(".env")) loadEnvFile(".env");
process.env.DATABASE_URL = queryUrl(testDatabaseUrl());
process.env.UPLOADS_DIR = mkdtempSync(join(tmpdir(), "hedeflerbir-int-"));
for (const key of ["SMTP_HOST", "RESEND_API_KEY", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "TRUSTED_PROXY_HOPS"]) delete process.env[key];

/**
 * Next.js and Auth.js runtime stand-ins. Everything else (Prisma, the actions, guards, domain rules) is the real code.
 * - `after()` callbacks are queued; `flushAfter()` (support/next.ts) runs them, as Next.js would after the response.
 * - `headers()` returns `requestHeaders` (support/next.ts).
 * - `redirect()` / `notFound()` throw a `NavigationError` the tests can assert on.
 * - `NextAuth(config)` keeps the config (so tests call the real `authorize()`), and `auth()` returns the session
 *   set with `signInAs()` (support/session.ts).
 * - E-mails are recorded, never sent.
 */
vi.mock("next/server", async (importOriginal) => {
  const { afterQueue } = await import("./next");
  return { ...(await importOriginal<typeof NextServer>()), after: (task: unknown) => afterQueue.push(task) };
});
vi.mock("next/headers", async () => {
  const { requestHeaders } = await import("./next");
  return { headers: async () => requestHeaders, cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false }) };
});
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined, unstable_cache: <T>(fn: T) => fn }));
vi.mock("next/navigation", async () => {
  const { NavigationError } = await import("./next");
  return {
    redirect: (path: string) => {
      throw new NavigationError("redirect", path);
    },
    notFound: () => {
      throw new NavigationError("notFound", "");
    },
  };
});
vi.mock("next-auth", async () => {
  const { authState } = await import("./session");
  const { NavigationError } = await import("./next");
  class CredentialsSignin extends Error {
    code = "credentials";
  }
  return {
    CredentialsSignin,
    default: (config: unknown) => {
      authState.config = config as typeof authState.config;
      return { auth: async () => authState.session, handlers: {}, signIn: async () => undefined, signOut: async ({ redirectTo }: { redirectTo: string }) => {
          authState.session = null;
          throw new NavigationError("redirect", redirectTo);
        },
      };
    },
  };
});
vi.mock("next-auth/providers/credentials", () => ({ default: (options: unknown) => options }));
vi.mock("@/server/email", async (importOriginal) => {
  const { emailFailures, sentEmails } = await import("./next");
  return {
    ...(await importOriginal<typeof Email>()),
    sendEmail: async (message: { to: string; subject: string; react?: unknown }) => {
      if (emailFailures.remaining > 0) {
        emailFailures.remaining--;
        throw new Error(`SMTP server rejected the message to ${message.to}`);
      }
      sentEmails.push({ to: message.to, subject: message.subject, react: message.react });
    },
  };
});

beforeAll(async () => {
  const { resetDatabase } = await import("./db");
  await resetDatabase();
});

afterAll(async () => {
  const { db } = await import("@/server/db");
  await db.$disconnect();
});
