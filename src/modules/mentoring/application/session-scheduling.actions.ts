"use server";

import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db, lockKeys } from "@/server/db";
import { requireRole } from "@/server/auth/guards";
import { recordAudit } from "@/server/audit";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { canBook } from "../domain/appointment-policy";
import { sessionScheduleSchema, teamBookingSchema } from "../domain/schemas";
import { partySelect, revalidateMentoring } from "./mentoring-shared";

// Admin: defining team sessions. Both create a PENDING appointment; status changes live in session-lifecycle.actions.ts.

class BookingConflict extends Error {}
/** The mentor's slot at that start time has cancelled sessions of another length. */
class SlotHistoryError extends Error {}
class SessionClashError extends Error {}

const ACTIVE_STATUSES = ["PENDING", "CONFIRMED"] as const;

/** The team's contact (Appointment.studentId): its representative, else the first member alphabetically. */
const teamWithContact = (teamId: string) =>
  db.team.findUnique({
    where: { id: teamId },
    select: {
      id: true,
      name: true,
      representativeId: true,
      members: { where: { isActive: true, role: "STUDENT" }, orderBy: [{ name: "asc" }, { surname: "asc" }], select: { id: true, ...partySelect } },
    },
  });

const contactOf = (team: NonNullable<Awaited<ReturnType<typeof teamWithContact>>>) =>
  team.members.find((m) => m.id === team.representativeId) ?? team.members[0];

/**
 * Admin reserves an open mentor slot for a team. The session starts PENDING: the mentor and the team
 * only see it (and get notified) once an admin approves it.
 */
export async function bookForTeamAction(input: unknown): Promise<ActionResult<{ appointmentId: string }>> {
  const admin = await requireRole("ADMIN");

  const parsed = teamBookingSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);

  const [slot, team] = await Promise.all([
    db.mentorSlot.findUnique({
      where: { id: parsed.data.slotId },
      select: { id: true, startTime: true, endTime: true, isBooked: true, mentor: { select: { id: true, role: true, isActive: true } } },
    }),
    teamWithContact(parsed.data.teamId),
  ]);
  if (!slot || slot.mentor.role !== "MENTOR" || !slot.mentor.isActive) return fail("Bu saat artık mevcut değil.");
  if (!team) return fail("Ekip bulunamadı.");
  const contact = contactOf(team);
  if (!contact) return fail("Bu ekipte aktif katılımcı yok.");

  const eligibility = canBook(slot);
  if (!eligibility.allowed) return fail(eligibility.reason);

  const meetingLink = parsed.data.meetingLink;
  let appointmentId: string;
  try {
    appointmentId = await db.$transaction(async (tx) => {
      // One booking per mentor and team at a time: the clash check below then sees every session committed before it.
      await lockKeys(tx, `mentor:${slot.mentor.id}`, `team:${team.id}`);
      // Neither the mentor nor the team may already have an overlapping session (an admin's ad-hoc session can
      // overlap a slot the mentor published later).
      const clash = await tx.appointment.findFirst({
        where: {
          OR: [{ mentorId: slot.mentor.id }, { teamId: team.id }],
          status: { in: [...ACTIVE_STATUSES] },
          slot: { startTime: { lt: slot.endTime }, endTime: { gt: slot.startTime } },
        },
        select: { id: true },
      });
      if (clash) throw new SessionClashError();
      // Conditional claim — exactly one concurrent request can flip isBooked.
      const claim = await tx.mentorSlot.updateMany({
        where: { id: slot.id, isBooked: false, startTime: { gt: new Date() } },
        data: { isBooked: true },
      });
      if (claim.count !== 1) throw new BookingConflict();

      const appointment = await tx.appointment.create({
        data: { slotId: slot.id, studentId: contact.id, teamId: team.id, mentorId: slot.mentor.id, status: "PENDING", meetingLink, notes: parsed.data.notes || null },
        select: { id: true },
      });
      return appointment.id;
    });
  } catch (error) {
    if (error instanceof BookingConflict) return fail("Bu saat az önce başka bir ekibe verildi.");
    if (error instanceof SessionClashError) return fail("Mentorun veya ekibin bu saatte başka bir seansı var.");
    throw error;
  }

  await recordAudit({
    action: "appointment.scheduled",
    actorId: admin.id,
    targetType: "appointment",
    targetId: appointmentId,
    metadata: { team: team.name, mentorId: slot.mentor.id, startTime: slot.startTime.toISOString() },
  });
  revalidateMentoring();
  return ok({ appointmentId });
}

/**
 * Admin defines a session between a team and a mentor at any date/time, independent of the mentor's
 * published availability. Created PENDING; an open slot at the same start is reused, other overlapping
 * open slots are closed so nobody else can be booked on top of it.
 */
export async function scheduleSessionAction(input: unknown): Promise<ActionResult<{ appointmentId: string }>> {
  const admin = await requireRole("ADMIN");
  const parsed = sessionScheduleSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);

  const start = new Date(parsed.data.start);
  const end = new Date(start.getTime() + parsed.data.durationMinutes * 60_000);
  if (start <= new Date()) return fail("Geçmiş bir saate seans tanımlanamaz.", { start: ["İleri bir tarih seçin."] });

  const [mentor, team] = await Promise.all([
    db.user.findFirst({ where: { id: parsed.data.mentorId, role: "MENTOR", isActive: true }, select: { id: true } }),
    teamWithContact(parsed.data.teamId),
  ]);
  if (!mentor) return fail("Mentor bulunamadı.", { mentorId: ["Bir mentor seçin."] });
  if (!team) return fail("Ekip bulunamadı.", { teamId: ["Bir ekip seçin."] });
  const contact = contactOf(team);
  if (!contact) return fail("Bu ekipte aktif katılımcı yok.", { teamId: ["Önce ekibe üye ekleyin."] });

  const overlap = { startTime: { lt: end }, endTime: { gt: start } };
  const [mentorClash, teamClash] = await Promise.all([
    db.appointment.findFirst({ where: { mentorId: mentor.id, status: { in: [...ACTIVE_STATUSES] }, slot: overlap }, select: { id: true } }),
    db.appointment.findFirst({ where: { teamId: team.id, status: { in: [...ACTIVE_STATUSES] }, slot: overlap }, select: { id: true } }),
  ]);
  if (mentorClash) return fail("Mentorun bu saatte başka bir seansı var.", { start: ["Başka bir saat seçin."] });
  if (teamClash) return fail("Ekibin bu saatte başka bir seansı var.", { start: ["Başka bir saat seçin."] });

  let appointmentId: string;
  try {
    appointmentId = await db.$transaction(async (tx) => {
      // Re-checked under the mentor and team locks: two admins scheduling the same mentor or team at once must not
      // both succeed (without the lock, both READ COMMITTED transactions would see no clash).
      await lockKeys(tx, `mentor:${mentor.id}`, `team:${team.id}`);
      const clash = await tx.appointment.findFirst({
        where: { OR: [{ mentorId: mentor.id }, { teamId: team.id }], status: { in: [...ACTIVE_STATUSES] }, slot: overlap },
        select: { id: true },
      });
      if (clash) throw new SessionClashError();
      const sameStart = await tx.mentorSlot.findUnique({
        where: { mentorId_startTime: { mentorId: mentor.id, startTime: start } },
        select: { id: true, endTime: true, _count: { select: { appointments: true } } },
      });
      // A slot with history (cancelled sessions) keeps its length: rewriting endTime would change the duration of
      // those sessions in reports and exports. (mentorId, startTime) is unique, so a different length can't reuse it.
      if (sameStart && sameStart._count.appointments > 0 && sameStart.endTime.getTime() !== end.getTime()) throw new SlotHistoryError();
      const slot = sameStart
        ? await tx.mentorSlot.update({ where: { id: sameStart.id }, data: { endTime: end, isBooked: true }, select: { id: true } })
        : await tx.mentorSlot.create({ data: { mentorId: mentor.id, startTime: start, endTime: end, isBooked: true, adHoc: true }, select: { id: true } });
      await tx.mentorSlot.updateMany({ where: { mentorId: mentor.id, id: { not: slot.id }, isBooked: false, ...overlap }, data: { isBooked: true } });
      const appointment = await tx.appointment.create({
        data: {
          slotId: slot.id,
          studentId: contact.id,
          teamId: team.id,
          mentorId: mentor.id,
          status: "PENDING",
          meetingLink: parsed.data.meetingLink,
          notes: parsed.data.notes || null,
          adminNotes: parsed.data.adminNotes || null,
        },
        select: { id: true },
      });
      return appointment.id;
    });
  } catch (error) {
    if (error instanceof SlotHistoryError) {
      return fail("Mentorun bu başlangıç saatinde iptal edilmiş, farklı süreli bir seansı var. Süreyi aynı tutun ya da birkaç dakika farklı bir saat seçin.", { start: ["Başka bir saat seçin."] });
    }
    // P2002: a concurrent request created the mentor's slot at the same start time first.
    if (error instanceof SessionClashError || (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) {
      return fail("Bu saat az önce doldu. Başka bir saat seçin.", { start: ["Başka bir saat seçin."] });
    }
    throw error;
  }

  await recordAudit({
    action: "appointment.scheduled",
    actorId: admin.id,
    targetType: "appointment",
    targetId: appointmentId,
    metadata: { team: team.name, mentorId: mentor.id, startTime: start.toISOString() },
  });
  revalidateMentoring();
  return ok({ appointmentId });
}
