import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { db } from "./db";

const DATABASE_TIMEOUT_MS = 3_000;
/** Reuse one result this long, so a flood of health checks can't take connections from real requests. */
const CACHE_MS = 5_000;

export interface HealthReport {
  status: "ok" | "degraded";
  database: "ok" | "error";
  /** Next.js build id of the running deploy: tells whether a deploy went live. */
  buildId: string | null;
  uptimeSeconds: number;
  checkedAt: string;
}

let buildId: string | null | undefined;
function readBuildId(): string | null {
  if (buildId === undefined) {
    try {
      buildId = readFileSync(path.join(process.cwd(), ".next", "BUILD_ID"), "utf8").trim() || null;
    } catch {
      buildId = null; // `next dev` has no BUILD_ID
    }
  }
  return buildId;
}

async function checkDatabase(): Promise<HealthReport["database"]> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      db.$queryRaw`SELECT 1`,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), DATABASE_TIMEOUT_MS);
      }),
    ]);
    return "ok";
  } catch (error) {
    // Name only: a connection error message can contain the host and user.
    console.error(`[health] database check failed: ${error instanceof Error ? error.name : "unknown"}`);
    return "error";
  } finally {
    clearTimeout(timer);
  }
}

let cached: { at: number; report: Promise<HealthReport> } | null = null;

/** Liveness plus a database round trip, for uptime monitors and deploy checks. Reveals no configuration. */
export function healthReport(): Promise<HealthReport> {
  const now = Date.now();
  if (cached && now - cached.at < CACHE_MS) return cached.report;
  const report = checkDatabase().then((database): HealthReport => ({
    status: database === "ok" ? "ok" : "degraded",
    database,
    buildId: readBuildId(),
    uptimeSeconds: Math.round(process.uptime()),
    checkedAt: new Date().toISOString(),
  }));
  cached = { at: now, report };
  return report;
}
