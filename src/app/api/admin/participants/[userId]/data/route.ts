import { recordId } from "@/lib/ids";
import { recordAudit } from "@/server/audit";
import { getSessionUser } from "@/server/auth/guards";
import { zipStream } from "@/server/export/zip";
import { HTTP_ERRORS, jsonError } from "@/server/http";
import { RATE_LIMITED_MESSAGE, rateLimited, retryAfter } from "@/server/rate-limit";
import { collectPersonData, personDataEntries } from "@/modules/administration/application/person-data.service";

export const runtime = "nodejs";

/** GET: one participant's personal data and uploads as a ZIP (KVKK access request), for admins only. */
export async function GET(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const admin = await getSessionUser();
  if (!admin) return jsonError(401, HTTP_ERRORS.unauthorized);
  if (admin.role !== "ADMIN") return jsonError(403, HTTP_ERRORS.forbidden);
  if (rateLimited("export", admin.id)) return jsonError(429, RATE_LIMITED_MESSAGE, { "Retry-After": retryAfter("export") });

  const userId = recordId((await params).userId);
  const collected = userId ? await collectPersonData(userId) : null;
  if (!collected) return jsonError(404, HTTP_ERRORS.notFound);

  await recordAudit({ action: "user.data_downloaded", actorId: admin.id, targetType: "user", targetId: userId, metadata: { files: collected.files.length } });
  const now = new Date();
  return new Response(zipStream(personDataEntries(collected, now), now), {
    headers: {
      "Content-Type": "application/zip",
      // No name in the file name: it ends up in download histories and on shared computers.
      "Content-Disposition": `attachment; filename="hedeflerbir-kisisel-veri-${now.toISOString().slice(0, 10)}.zip"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
