import { healthReport } from "@/server/health";

export const dynamic = "force-dynamic";

/** Public health check: 200 when the app and the database answer, 503 when the database doesn't. */
export async function GET() {
  const report = await healthReport();
  return Response.json(report, { status: report.status === "ok" ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
