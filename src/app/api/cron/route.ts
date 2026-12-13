import { createHash, timingSafeEqual } from "node:crypto";
import { ok } from "@/lib/action-result";
import { configured } from "@/server/config";
import { jsonError } from "@/server/http";
import { runScheduledJobs } from "@/modules/administration/application/scheduled-jobs.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Shorter secrets are treated as unset: the endpoint is public and the secret is its only lock. */
const MIN_SECRET_LENGTH = 32;

const digest = (value: string) => createHash("sha256").update(value).digest();

function authorized(request: Request): boolean | "unconfigured" {
  const secret = process.env.CRON_SECRET;
  if (!configured(secret) || secret.length < MIN_SECRET_LENGTH) return "unconfigured";
  const header = request.headers.get("authorization") ?? "";
  const sent = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  return timingSafeEqual(digest(sent), digest(secret));
}

const globalForCron = globalThis as unknown as { cronRunning?: boolean };

/**
 * Hourly scheduled jobs (`scheduled-jobs.service.ts`), called by a Hostinger "Node.js" cron job
 * running `.next/cron.js` (copied from `scripts/cron.js` by the build), which reads CRON_SECRET
 * from the deployed environment.
 * The secret goes in a header, never the URL (URLs end up in proxy logs).
 */
export async function POST(request: Request) {
  const access = authorized(request);
  if (access === "unconfigured") return jsonError(503, "Zamanlanmış işler yapılandırılmamış.");
  if (!access) return jsonError(401, "Geçersiz anahtar.");
  if (globalForCron.cronRunning) return jsonError(409, "Zamanlanmış işler zaten çalışıyor.");

  globalForCron.cronRunning = true;
  const started = Date.now();
  try {
    const results = await runScheduledJobs();
    console.info(JSON.stringify({ event: "cron", ms: Date.now() - started, results }));
    const failed = results.some((r) => !r.ok);
    return Response.json(ok({ results }), { status: failed ? 500 : 200, headers: { "Cache-Control": "no-store" } });
  } finally {
    globalForCron.cronRunning = false;
  }
}
