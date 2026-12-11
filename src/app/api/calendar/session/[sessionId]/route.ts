import { HTTP_ERRORS, jsonError } from "@/server/http";
import { db } from "@/server/db";
import { recordId } from "@/lib/ids";
import { getSessionUser } from "@/server/auth/guards";
import { buildIcs } from "@/lib/calendar";
import { sessionCalendarEvent } from "@/modules/learning/domain/calendar-event";
import { ownedCourseWhere } from "@/modules/learning/domain/program";

/** .ics for a live session: enrolled students, the course instructor or an admin. */
export async function GET(_request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError(401, HTTP_ERRORS.unauthorized);

  const sessionId = recordId((await params).sessionId);
  // An id that can't be a record never reaches the database.
  if (!sessionId) return jsonError(404, HTTP_ERRORS.notFound);
  const session = await db.courseSession.findFirst({
    where: {
      id: sessionId,
      ...(user.role === "ADMIN"
        ? {}
        : user.role === "INSTRUCTOR"
          ? { OR: [{ instructorId: user.id }, { course: ownedCourseWhere(user.id) }] }
          : { course: { status: { not: "DRAFT" }, enrollments: { some: { studentId: user.id } } } }),
    },
    select: { id: true, title: true, scheduleDate: true, durationMinutes: true, meetingUrl: true, course: { select: { title: true } } },
  });
  if (!session) return jsonError(404, HTTP_ERRORS.notFound);

  const ics = buildIcs(sessionCalendarEvent({ ...session, courseTitle: session.course.title }));
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="hedeflerbir-ders-${session.id}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
