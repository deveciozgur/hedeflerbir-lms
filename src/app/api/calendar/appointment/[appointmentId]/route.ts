import { HTTP_ERRORS, jsonError } from "@/server/http";
import { db } from "@/server/db";
import { recordId } from "@/lib/ids";
import { getSessionUser } from "@/server/auth/guards";
import { buildIcs } from "@/lib/calendar";
import { fullName } from "@/lib/utils";
import { appointmentCalendarEvent } from "@/modules/mentoring/domain/calendar-event";

/** .ics for a mentoring appointment: its mentor, its contact student or any member of its team (all see it on /mentors). */
export async function GET(_request: Request, { params }: { params: Promise<{ appointmentId: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError(401, HTTP_ERRORS.unauthorized);

  const appointmentId = recordId((await params).appointmentId);
  // An id that can't be a record never reaches the database.
  if (!appointmentId) return jsonError(404, HTTP_ERRORS.notFound);
  const me = await db.user.findUnique({ where: { id: user.id }, select: { teamId: true } });
  const appointment = await db.appointment.findFirst({
    where: {
      id: appointmentId,
      status: "CONFIRMED",
      OR: [{ studentId: user.id }, { mentorId: user.id }, ...(me?.teamId ? [{ teamId: me.teamId }] : [])],
    },
    select: {
      id: true,
      meetingLink: true,
      studentId: true,
      slot: { select: { startTime: true, endTime: true } },
      student: { select: { name: true, surname: true } },
      mentor: { select: { name: true, surname: true } },
    },
  });
  if (!appointment) return jsonError(404, HTTP_ERRORS.notFound);

  const withName = fullName(appointment.studentId === user.id ? appointment.mentor : appointment.student);
  const ics = buildIcs(appointmentCalendarEvent({ id: appointment.id, ...appointment.slot, meetingLink: appointment.meetingLink, withName }));
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="hedeflerbir-seans-${appointment.id}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
