import "server-only";
import { db } from "@/server/db";
import type { SessionUser } from "@/server/auth/guards";

/**
 * An approved mentoring session for its `.ics` download, or null when the viewer is not its mentor, its contact
 * student or a member of its team (everyone who sees it on /mentors or the mentor panel).
 */
export async function appointmentForCalendar(viewer: Pick<SessionUser, "id">, appointmentId: string) {
  const me = await db.user.findUnique({ where: { id: viewer.id }, select: { teamId: true } });
  return db.appointment.findFirst({
    where: {
      id: appointmentId,
      status: "CONFIRMED",
      OR: [{ studentId: viewer.id }, { mentorId: viewer.id }, ...(me?.teamId ? [{ teamId: me.teamId }] : [])],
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
}
