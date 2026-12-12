"use server";

import { z } from "zod";
import { db } from "@/server/db";
import { requireRole } from "@/server/auth/guards";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { formatDateTime } from "@/lib/format";
import { appointmentTransition, audienceIds } from "../domain/appointment-transition";
import { meetingLinkSchema } from "../domain/schemas";
import { actorFor, revalidateMentoring } from "./mentoring-shared";

/** Mentor (own approved sessions) or admin sets the external meeting link; the team is told once it changes. */
export async function setMeetingLinkAction(input: unknown): Promise<ActionResult> {
  const user = await requireRole("MENTOR", "ADMIN");
  const parsed = meetingLinkSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen bağlantıyı kontrol edin.", z.flattenError(parsed.error).fieldErrors);

  const appointment = await db.appointment.findFirst({
    where: { id: parsed.data.appointmentId, status: { in: ["PENDING", "CONFIRMED"] }, ...(user.role === "MENTOR" ? { mentorId: user.id, status: "CONFIRMED" } : {}) },
    select: { id: true, status: true, meetingLink: true, studentId: true, mentorId: true, slot: { select: { startTime: true } }, team: { select: { members: { where: { isActive: true }, select: { id: true } } } } },
  });
  if (!appointment) return fail("Seans bulunamadı.");

  const link = parsed.data.meetingLink;
  const transition = appointmentTransition(
    { status: appointment.status, startTime: appointment.slot.startTime },
    { type: "setMeetingLink", link, currentLink: appointment.meetingLink },
    actorFor(user, appointment),
  );
  if (!transition.allowed) return fail(transition.reason);
  if (transition.unchanged) return ok(undefined);

  // Teams only see approved sessions, so a PENDING one stays silent until "Onayla".
  const memberIds = audienceIds(transition.notify, {
    mentorId: appointment.mentorId,
    contactId: appointment.studentId,
    teamMemberIds: appointment.team?.members.map((m) => m.id) ?? null,
    actorId: user.id,
  });
  const updated = await db.$transaction(async (tx) => {
    // Conditional on the status just read: a session cancelled or completed in the meantime keeps its link.
    const { count } = await tx.appointment.updateMany({ where: { id: appointment.id, status: transition.from }, data: { meetingLink: link } });
    if (count === 0) return false;
    if (memberIds.length > 0) {
      await tx.notification.createMany({
        data: memberIds.map((userId) => ({
          userId,
          type: "SYSTEM" as const,
          title: "Mentorluk görüşme bağlantısı eklendi",
          body: `${formatDateTime(appointment.slot.startTime)} · Bağlantı: ${link}`,
          href: "/mentors",
        })),
      });
    }
    return true;
  });
  if (!updated) return fail("Seans az önce güncellendi; sayfayı yenileyin.");
  revalidateMentoring();
  return ok(undefined);
}
