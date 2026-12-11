import "server-only";
import { db } from "@/server/db";

const DUE_SOON_MS = 48 * 60 * 60 * 1000;

const hrefOf = (assignmentId: string) => `/assignments/${assignmentId}`;

/**
 * "Assignment due soon" notifications: one per (participant, assignment), for assignments in published courses due
 * within 48 hours that the participant hasn't submitted. The hourly scheduler (`/api/cron`) runs it for everyone;
 * the participant dashboard runs it for its viewer, so reminders still arrive where no cron job is set up.
 * Returns the number of notifications created.
 */
export async function remindDueAssignments(studentId?: string): Promise<number> {
  const now = new Date();
  const enrolled = { status: "ACTIVE" as const, student: { isActive: true, role: "STUDENT" as const }, ...(studentId ? { studentId } : {}) };
  const due = await db.assignment.findMany({
    where: {
      dueDate: { gt: now, lte: new Date(now.getTime() + DUE_SOON_MS) },
      course: { status: { not: "DRAFT" }, enrollments: { some: enrolled } },
    },
    select: {
      id: true,
      title: true,
      course: { select: { enrollments: { where: enrolled, select: { studentId: true } } } },
      submissions: { where: studentId ? { studentId } : {}, select: { studentId: true } },
    },
  });

  const wanted = due.flatMap((a) => {
    const submitted = new Set(a.submissions.map((s) => s.studentId));
    return a.course.enrollments.filter((e) => !submitted.has(e.studentId)).map((e) => ({ userId: e.studentId, assignment: a }));
  });
  if (wanted.length === 0) return 0;

  const already = await db.notification.findMany({
    where: { type: "ASSIGNMENT_DUE", href: { in: due.map((a) => hrefOf(a.id)) }, userId: { in: [...new Set(wanted.map((w) => w.userId))] } },
    select: { userId: true, href: true },
  });
  const sent = new Set(already.map((n) => `${n.userId} ${n.href}`));
  const fresh = wanted.filter((w) => !sent.has(`${w.userId} ${hrefOf(w.assignment.id)}`));
  if (fresh.length === 0) return 0;

  const { count } = await db.notification.createMany({
    data: fresh.map(({ userId, assignment }) => ({
      userId,
      type: "ASSIGNMENT_DUE" as const,
      title: "Ödev teslimi yaklaşıyor",
      body: `${assignment.title} için son 48 saat.`,
      href: hrefOf(assignment.id),
    })),
  });
  return count;
}
