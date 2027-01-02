import "server-only";
import { db } from "@/server/db";
import type { SessionUser } from "@/server/auth/guards";
import { ownsCourse } from "@/modules/learning/domain/program";

/**
 * The stored file of a submission, or null when it doesn't exist or the viewer may not download it: an admin, the
 * student who submitted it, the course's instructor, or the instructor giving the training it belongs to.
 */
export async function submissionFileFor(viewer: Pick<SessionUser, "id" | "role">, submissionId: string) {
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
    (viewer.role === "ADMIN" ||
      submission.studentId === viewer.id ||
      ownsCourse(submission.assignment.course, viewer.id) ||
      // The instructor giving the training the assignment belongs to.
      submission.assignment.session?.instructorId === viewer.id);
  // An erased participant's graded submission keeps its score but has no file.
  return allowed && submission.fileUrl ? { fileUrl: submission.fileUrl, fileName: submission.fileName } : null;
}
