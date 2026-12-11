import { getSessionUser } from "@/server/auth/guards";
import { recordAudit } from "@/server/audit";
import { buildExportTable } from "@/modules/administration/application/export-data";
import { exportFileName, exportQuerySchema, toFilters, type ExportFormat, type ExportTable } from "@/modules/administration/domain/export-datasets";

export const runtime = "nodejs";

type Writer = (t: ExportTable) => Uint8Array | Promise<Uint8Array>;

/**
 * Writers load on demand: exceljs and @react-pdf are heavy external packages, and a module that fails to
 * load on the host must break only its own format, not the auth check or the other formats.
 */
const WRITERS: Record<ExportFormat, { contentType: string; load: () => Promise<Writer> }> = {
  csv: { contentType: "text/csv; charset=utf-8", load: async () => (await import("@/server/export/csv")).writeCsv },
  xlsx: { contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", load: async () => (await import("@/server/export/xlsx")).writeXlsx },
  pdf: { contentType: "application/pdf", load: async () => (await import("@/server/export/pdf")).writePdf },
};

/** GET /api/admin/exports?dataset=participants&format=xlsx&courseId=…&from=YYYY-MM-DD&to=YYYY-MM-DD */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (user.role !== "ADMIN") return new Response("Forbidden", { status: 403 });

  const params = Object.fromEntries([...new URL(request.url).searchParams].filter(([, v]) => v !== ""));
  const query = exportQuerySchema.safeParse(params);
  if (!query.success) return Response.json({ error: "Geçersiz dışa aktarma parametreleri." }, { status: 400 });

  const writer = WRITERS[query.data.format];
  let body: Uint8Array;
  let rows: number;
  try {
    const table = await buildExportTable(query.data.dataset, toFilters(query.data));
    rows = table.rows.length;
    body = await (await writer.load())(table);
  } catch (error) {
    console.error(`[exports] ${query.data.dataset}.${query.data.format} failed`, error);
    return Response.json({ error: "Dışa aktarma dosyası oluşturulamadı. Başka bir biçim deneyin ya da daha sonra tekrar deneyin." }, { status: 500 });
  }

  // Personal data left the system (KVKK): who exported which dataset, with which filters, how many rows.
  await recordAudit({
    action: "export.downloaded",
    actorId: user.id,
    targetType: "export",
    metadata: { dataset: query.data.dataset, format: query.data.format, rows, courseId: query.data.courseId ?? null, from: query.data.from ?? null, to: query.data.to ?? null },
  });
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": writer.contentType,
      "Content-Disposition": `attachment; filename="${exportFileName(query.data.dataset, query.data.format)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
