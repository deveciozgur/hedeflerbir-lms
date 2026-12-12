import "server-only";
import { db } from "@/server/db";
import type { SessionUser } from "@/server/auth/guards";
import { ownedCourseWhere } from "../domain/program";

/**
 * A live session for its `.ics` download, or null when the viewer may not see it: an admin sees every session, an
 * instructor the ones they teach or whose course they own, anyone else only sessions of published courses they are
 * enrolled in.
 */
export function sessionForCalendar(viewer: Pick<SessionUser, "id" | "role">, sessionId: string) {
  return db.courseSession.findFirst({
    where: {
      id: sessionId,
      ...(viewer.role === "ADMIN"
        ? {}
        : viewer.role === "INSTRUCTOR"
          ? { OR: [{ instructorId: viewer.id }, { course: ownedCourseWhere(viewer.id) }] }
          : { course: { status: { not: "DRAFT" }, enrollments: { some: { studentId: viewer.id } } } }),
    },
    select: { id: true, title: true, scheduleDate: true, durationMinutes: true, meetingUrl: true, course: { select: { title: true } } },
  });
}
