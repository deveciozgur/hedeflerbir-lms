/**
 * Hourly trigger for `POST /api/cron`, run by hPanel's "Node.js" cron job type with the path
 * `.next/cron.js`: `npm run build` copies this file there, because Hostinger publishes the build
 * output but not `scripts/`. hPanel runs it as `node --env-file=<deployed .env> <app>/.next/cron.js`,
 * so CRON_SECRET comes from the app's environment and never appears in the cron command.
 * Prints one line with the HTTP status and the response body; exits 1 on anything but 200.
 */
const secret = process.env.CRON_SECRET;
const base = (process.env.AUTH_URL || "https://app.hedeflerbir.com").replace(/\/+$/, "");

if (!secret) {
  console.error("[cron] CRON_SECRET is not set in this environment");
  process.exit(1);
}

try {
  const response = await fetch(`${base}/api/cron`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(120_000),
  });
  console.log(`[cron] ${response.status} ${await response.text()}`);
  process.exitCode = response.ok ? 0 : 1;
} catch (error) {
  console.error(`[cron] request failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
