import { HTTP_ERRORS, jsonError } from "@/server/http";
import { db } from "@/server/db";
import { recordId } from "@/lib/ids";
import { getSessionUser } from "@/server/auth/guards";
import { getStorage } from "@/server/storage";
import { previewOf } from "@/modules/assignments/domain/file-policy";
import { ownsCourse } from "@/modules/learning/domain/program";

/** Authorized submission download: the owning student, the course instructor, or an admin. */
export async function GET(request: Request, { params }: { params: Promise<{ submissionId: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError(401, HTTP_ERRORS.unauthorized);

  const submissionId = recordId((await params).submissionId);
  // An id that can't be a record never reaches the database.
  if (!submissionId) return jsonError(404, HTTP_ERRORS.notFound);
  const submission = await db.submission.findUnique({
    where: { id: submissionId },
    select: {
      fileUrl: true,
      fileName: true,
      studentId: true,
      assignment: { select: { course: { select: { instructorId: true, slug: true } }, session: { select: { instructorId: true } } } },
    },
  });

  const allowed =
    submission &&
    (user.role === "ADMIN" ||
      submission.studentId === user.id ||
      ownsCourse(submission.assignment.course, user.id) ||
      // The instructor giving the training the assignment belongs to.
      submission.assignment.session?.instructorId === user.id);
  if (!allowed) return jsonError(404, HTTP_ERRORS.notFound);

  // ?inline=1 lets the grading desk preview PDFs/images in place; other types always download.
  const preview = new URL(request.url).searchParams.get("inline") === "1" ? previewOf(submission.fileName) : null;
  try {
    return await getStorage().download(
      submission.fileUrl,
      submission.fileName ?? "teslim",
      preview ? { inline: { contentType: preview.contentType, maxAgeSeconds: 300 } } : undefined,
    );
  } catch (error) {
    // The record exists but the file doesn't (local uploads are lost on every deploy until S3/R2 or an outside UPLOADS_DIR is set).
    console.error("[files] submission file missing", { submissionId, error: error instanceof Error ? error.name : error });
    return jsonError(404, "Dosya bulunamadı.");
  }
}
