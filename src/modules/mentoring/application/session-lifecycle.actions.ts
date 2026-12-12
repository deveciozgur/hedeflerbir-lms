"use server";

import { after } from "next/server";
import { db } from "@/server/db";
import { requireRole } from "@/server/auth/guards";
import { recordAudit } from "@/server/audit";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { awardBadgesSafely } from "@/modules/engagement/application/badges.service";
import { formatDateTime } from "@/lib/format";
import { appointmentTransition, audienceIds } from "../domain/appointment-transition";
import { appointmentIdSchema } from "../domain/schemas";
import { sendAppointmentBookedEmails, sendAppointmentCancelledEmail } from "./appointment-emails";
import { actorFor, partySelect, revalidateMentoring } from "./mentoring-shared";

// Status changes of a team session (approve, cancel, complete). The rules live in `appointmentTransition()`; each
// action keeps the ownership filter in its query and claims the change with a conditional `updateMany` on the status
// it read, so a concurrent change makes it fail instead of overwriting.

/** "Onayla": PENDING → CONFIRMED. From now on the mentor and every team member see it and are notified. */
export async function approveAppointmentAction(appointmentId: unknown): Promise<ActionResult> {
  const admin = await requireRole("ADMIN");
  const id = appointmentIdSchema.safeParse(appointmentId);
  if (!id.success) return fail("Geçersiz seans.");

  const appointment = await db.appointment.findUnique({
    where: { id: id.data },
    select: {
      id: true,
      status: true,
      meetingLink: true,
      notes: true,
      slot: { select: { startTime: true, endTime: true } },
      mentor: { select: { id: true, role: true, isActive: true, ...partySelect } },
      student: { select: { id: true, ...partySelect } },
      team: { select: { name: true, members: { where: { isActive: true }, select: { id: true } } } },
    },
  });
  if (!appointment) return fail("Seans bulunamadı.");
  const transition = appointmentTransition(
    { status: appointment.status, startTime: appointment.slot.startTime },
    // The mentor may have been suspended or given another role since the session was scheduled.
    { type: "approve", mentorActive: appointment.mentor.role === "MENTOR" && appointment.mentor.isActive },
    actorFor(admin, { mentorId: appointment.mentor.id, studentId: appointment.student.id }),
  );
  if (!transition.allowed) return fail(transition.reason);

  const when = formatDateTime(appointment.slot.startTime);
  const parties = {
    mentorId: appointment.mentor.id,
    contactId: appointment.student.id,
    teamMemberIds: appointment.team?.members.map((m) => m.id) ?? null,
    actorId: admin.id,
  };
  // The mentor gets their own notification; the team side is the active members (or the contact without a team).
  const memberIds = audienceIds({ ...transition.notify, mentor: false }, parties);
  // The status change and its notifications commit together: an approval never goes unannounced.
  const approved = await db.$transaction(async (tx) => {
    const { count } = await tx.appointment.updateMany({ where: { id: appointment.id, status: transition.from }, data: { status: transition.to, approvedAt: new Date() } });
    if (count === 0) return false;
    await tx.notification.createMany({
      data: [
        ...(transition.notify.mentor
          ? [{ userId: appointment.mentor.id, type: "APPOINTMENT_BOOKED" as const, title: `Yeni mentorluk seansı: ${appointment.team?.name ?? `${appointment.student.name} ${appointment.student.surname}`}`, body: when, href: "/mentor/appointments" }]
          : []),
        ...memberIds.map((userId) => ({
          userId,
          type: "APPOINTMENT_BOOKED" as const,
          title: "Ekibine mentorluk seansı planlandı",
          // Participants have no join button: the external link travels in the notification (and the .ics file).
          body: `${appointment.mentor.name} ${appointment.mentor.surname} · ${when}${appointment.meetingLink ? ` · Bağlantı: ${appointment.meetingLink}` : ""}`,
          href: "/mentors",
        })),
      ],
    });
    return true;
  });
  if (!approved) return fail("Seans az önce güncellendi; sayfayı yenileyin.");
  await recordAudit({
    action: "appointment.approved",
    actorId: admin.id,
    targetType: "appointment",
    targetId: appointment.id,
    metadata: { team: appointment.team?.name ?? null, mentorId: appointment.mentor.id, startTime: appointment.slot.startTime.toISOString() },
  });

  if (transition.email === "booked") after(() =>
    sendAppointmentBookedEmails({
      student: appointment.student,
      mentor: appointment.mentor,
      startTime: appointment.slot.startTime,
      endTime: appointment.slot.endTime,
      meetingLink: appointment.meetingLink,
      notes: appointment.notes,
    }),
  );

  revalidateMentoring();
  return ok(undefined);
}

export async function cancelAppointmentAction(appointmentId: unknown): Promise<ActionResult> {
  const user = await requireRole("STUDENT", "MENTOR", "ADMIN");
  const id = appointmentIdSchema.safeParse(appointmentId);
  if (!id.success) return fail("Geçersiz randevu.");

  const appointment = await db.appointment.findFirst({
    // Mentors and representatives only ever see approved sessions, so they may only cancel those; a PENDING
    // one is the admin's to withdraw (otherwise a guessed id would cancel a session they can't see).
    where: {
      id: id.data,
      ...(user.role === "MENTOR" ? { mentorId: user.id, status: { not: "PENDING" } } : user.role === "STUDENT" ? { studentId: user.id, status: { not: "PENDING" } } : {}),
    },
    select: {
      id: true,
      status: true,
      meetingLink: true,
      slot: { select: { id: true, startTime: true, endTime: true, adHoc: true } },
      student: { select: { id: true, ...partySelect } },
      mentor: { select: { id: true, ...partySelect } },
      team: { select: { members: { where: { isActive: true }, select: { id: true } } } },
    },
  });
  if (!appointment) return fail("Randevu bulunamadı.");

  const transition = appointmentTransition(
    { status: appointment.status, startTime: appointment.slot.startTime },
    { type: "cancel", slotAdHoc: appointment.slot.adHoc },
    actorFor(user, { mentorId: appointment.mentor.id, studentId: appointment.student.id }),
  );
  if (!transition.allowed) return fail(transition.reason);

  // Only an approved session was ever announced (a PENDING one is withdrawn silently); then everyone who was told
  // about it hears about the cancellation, except whoever cancelled it.
  const recipients = audienceIds(transition.notify, {
    mentorId: appointment.mentor.id,
    contactId: appointment.student.id,
    teamMemberIds: appointment.team?.members.map((m) => m.id) ?? null,
    actorId: user.id,
  });

  const cancelled = await db.$transaction(async (tx) => {
    // Conditional on the status we read: an approval that lands in between must not be cancelled unannounced.
    const { count } = await tx.appointment.updateMany({ where: { id: appointment.id, status: transition.from }, data: { status: transition.to } });
    if (count === 0) return false;
    // A student/admin cancellation re-opens a slot the mentor published; a mentor cancellation withdraws it, and an
    // admin's ad-hoc slot (scheduleSessionAction) was never availability, so it stays closed.
    await tx.mentorSlot.update({ where: { id: appointment.slot.id }, data: { isBooked: transition.slotBooked === true } });
    if (recipients.length > 0) {
      await tx.notification.createMany({
        data: recipients.map((userId) => ({
          userId,
          type: "APPOINTMENT_CANCELLED" as const,
          title: "Mentorluk seansı iptal edildi",
          body: formatDateTime(appointment.slot.startTime),
          href: userId === appointment.mentor.id ? "/mentor/appointments" : "/mentors",
        })),
      });
    }
    return true;
  });
  if (!cancelled) return fail("Seans az önce güncellendi; sayfayı yenileyin.");
  await recordAudit({
    action: "appointment.cancelled",
    actorId: user.id,
    targetType: "appointment",
    targetId: appointment.id,
    metadata: { from: appointment.status, by: user.role, startTime: appointment.slot.startTime.toISOString() },
  });

  if (transition.email === "cancelled") after(() =>
    sendAppointmentCancelledEmail(
      {
        student: appointment.student,
        mentor: appointment.mentor,
        startTime: appointment.slot.startTime,
        endTime: appointment.slot.endTime,
        meetingLink: appointment.meetingLink,
      },
      user.role === "MENTOR" ? "MENTOR" : user.role === "STUDENT" ? "STUDENT" : "ADMIN",
    ),
  );

  revalidateMentoring();
  return ok(undefined);
}

/** Mentor (own sessions) or admin (any) marks a session held; mentoring badges go to the whole team. */
export async function completeAppointmentAction(appointmentId: unknown): Promise<ActionResult> {
  const user = await requireRole("MENTOR", "ADMIN");
  const id = appointmentIdSchema.safeParse(appointmentId);
  if (!id.success) return fail("Geçersiz randevu.");

  const appointment = await db.appointment.findFirst({
    where: { id: id.data, ...(user.role === "MENTOR" ? { mentorId: user.id } : {}) },
    select: { id: true, status: true, studentId: true, mentorId: true, team: { select: { members: { where: { isActive: true }, select: { id: true } } } }, slot: { select: { startTime: true } } },
  });
  if (!appointment) return fail("Randevu bulunamadı.");

  const transition = appointmentTransition(
    { status: appointment.status, startTime: appointment.slot.startTime },
    { type: "complete" },
    actorFor(user, appointment),
  );
  if (!transition.allowed) return fail(transition.reason);

  // The team as it is now is who the session counted for; recorded so a later team change keeps the badge progress.
  const attendees = [...new Set([appointment.studentId, ...(appointment.team?.members.map((m) => m.id) ?? [])])];
  const completed = await db.$transaction(async (tx) => {
    const { count } = await tx.appointment.updateMany({ where: { id: appointment.id, status: transition.from }, data: { status: transition.to } });
    if (count === 0) return false;
    if (transition.recordAttendees) {
      await tx.appointmentAttendee.createMany({ data: attendees.map((userId) => ({ appointmentId: appointment.id, userId })), skipDuplicates: true });
    }
    return true;
  });
  if (!completed) return fail("Seans az önce güncellendi; sayfayı yenileyin.");
  await recordAudit({
    action: "appointment.completed",
    actorId: user.id,
    targetType: "appointment",
    targetId: appointment.id,
    metadata: { attendees: attendees.length, startTime: appointment.slot.startTime.toISOString() },
  });
  if (transition.recordAttendees) after(() => awardBadgesSafely(attendees));
  revalidateMentoring();
  return ok(undefined);
}
