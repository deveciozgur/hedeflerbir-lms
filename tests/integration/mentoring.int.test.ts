import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { approveAppointmentAction, cancelAppointmentAction, completeAppointmentAction } from "@/modules/mentoring/application/session-lifecycle.actions";
import { bookForTeamAction, scheduleSessionAction } from "@/modules/mentoring/application/session-scheduling.actions";
import { getMentorAppointments, listAppointments } from "@/modules/mentoring/application/mentor-portal.queries";
import { createAppointment, createTeam, createUser } from "./support/factories";
import { flushAfter, sentEmails } from "./support/next";
import { signInAs } from "./support/session";

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
const schedule = (mentorId: string, teamId: string, startHours: number, durationMinutes = 45) =>
  scheduleSessionAction({ mentorId, teamId, start: inHours(startHours), durationMinutes, meetingLink: "", notes: "", adminNotes: "" });

async function setup(memberCount = 2) {
  const admin = await createUser({ role: "ADMIN" });
  const mentor = await createUser({ role: "MENTOR" });
  const { team, members } = await createTeam(memberCount);
  signInAs(admin);
  return { admin, mentor, team, members };
}

describe("mentor session lifecycle", () => {
  it("schedules PENDING silently, then approval confirms it and tells the mentor and every member", async () => {
    const { mentor, team, members } = await setup(2);
    const scheduled = await schedule(mentor.id, team.id, 48);
    if (!scheduled.ok) throw new Error(scheduled.error);
    const id = scheduled.data.appointmentId;
    expect(await db.notification.count({ where: { userId: { in: [mentor.id, ...members.map((m) => m.id)] } } })).toBe(0);

    expect(await approveAppointmentAction(id)).toEqual({ ok: true, data: undefined });
    expect((await db.appointment.findUniqueOrThrow({ where: { id } })).status).toBe("CONFIRMED");
    const notified = await db.notification.findMany({ where: { type: "APPOINTMENT_BOOKED" }, select: { userId: true } });
    expect(notified.map((n) => n.userId).sort()).toEqual([mentor.id, ...members.map((m) => m.id)].sort());

    expect(await approveAppointmentAction(id)).toMatchObject({ ok: false, error: "Bu seans onay beklemiyor." });
    sentEmails.length = 0;
    await flushAfter();
    expect(sentEmails.length).toBeGreaterThan(0);
  });

  it("refuses overlapping sessions for the same mentor or the same team", async () => {
    const { mentor, team } = await setup(1);
    const otherMentor = await createUser({ role: "MENTOR" });
    const { team: otherTeam } = await createTeam(1);
    expect((await schedule(mentor.id, team.id, 72)).ok).toBe(true);

    expect(await schedule(mentor.id, otherTeam.id, 72.25)).toMatchObject({ ok: false, error: "Mentorun bu saatte başka bir seansı var." });
    expect(await schedule(otherMentor.id, team.id, 72.5)).toMatchObject({ ok: false, error: "Ekibin bu saatte başka bir seansı var." });
    expect((await schedule(mentor.id, otherTeam.id, 74)).ok).toBe(true);
  });

  it("booking an open slot also checks the mentor's other sessions (DB-3)", async () => {
    const { mentor, team } = await setup(1);
    const { team: otherTeam } = await createTeam(1);
    expect((await schedule(mentor.id, team.id, 96)).ok).toBe(true);
    // The mentor published a slot later that overlaps the admin's ad-hoc session.
    const start = new Date(Date.now() + 96 * 3_600_000 + 15 * 60_000);
    const slot = await db.mentorSlot.create({ data: { mentorId: mentor.id, startTime: start, endTime: new Date(start.getTime() + 30 * 60_000) } });
    expect(await bookForTeamAction({ slotId: slot.id, teamId: otherTeam.id, notes: "", meetingLink: "" })).toMatchObject({
      ok: false,
      error: "Mentorun veya ekibin bu saatte başka bir seansı var.",
    });
  });

  it("two parallel schedules for the same mentor and time: exactly one wins", async () => {
    const { mentor } = await setup(0);
    const { team: a } = await createTeam(1);
    const { team: b } = await createTeam(1);
    const results = await Promise.all([schedule(mentor.id, a.id, 120), schedule(mentor.id, b.id, 120)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.appointment.count({ where: { mentorId: mentor.id } })).toBe(1);
  });

  it("a PENDING session is invisible to the team's representative and the mentor; only an admin withdraws it, silently", async () => {
    const { admin, mentor, team, members } = await setup(1);
    const pending = await createAppointment({ mentorId: mentor.id, teamId: team.id, studentId: members[0]!.id, status: "PENDING", startsInMinutes: 24 * 60 });

    signInAs(members[0]!);
    expect(await cancelAppointmentAction(pending.id)).toMatchObject({ ok: false, error: "Randevu bulunamadı." });
    signInAs(mentor);
    expect(await cancelAppointmentAction(pending.id)).toMatchObject({ ok: false, error: "Randevu bulunamadı." });

    signInAs(admin);
    expect(await cancelAppointmentAction(pending.id)).toEqual({ ok: true, data: undefined });
    expect(await db.notification.count({ where: { type: "APPOINTMENT_CANCELLED" } })).toBe(0);
    // The admin's ad-hoc slot stays closed.
    expect((await db.mentorSlot.findUniqueOrThrow({ where: { id: pending.slotId } })).isBooked).toBe(true);
  });

  it("history lists every completed session, also one without an approval date, but never one withdrawn before approval", async () => {
    const mentor = await createUser({ role: "MENTOR" });
    const { team, members } = await createTeam(1);
    const base = { mentorId: mentor.id, teamId: team.id, studentId: members[0]!.id };
    const completed = await createAppointment({ ...base, status: "COMPLETED", startsInMinutes: -600 }); // approvedAt: null
    const held = await createAppointment({ ...base, status: "CONFIRMED", startsInMinutes: -300 });
    const cancelled = await createAppointment({ ...base, status: "CANCELLED", startsInMinutes: 600 });
    await db.appointment.update({ where: { id: cancelled.id }, data: { approvedAt: new Date() } });
    await createAppointment({ ...base, status: "CANCELLED", startsInMinutes: 900 }); // withdrawn while PENDING
    await createAppointment({ ...base, status: "PENDING", startsInMinutes: 1200 });
    await createAppointment({ ...base, status: "CONFIRMED", startsInMinutes: 1500 }); // still upcoming

    const expected = [cancelled.id, held.id, completed.id];
    expect((await getMentorAppointments(mentor.id, "past")).map((a) => a.id)).toEqual(expected);
    expect((await listAppointments("past")).filter((a) => expected.includes(a.id))).toHaveLength(3);
  });

  it("cancelling an approved session notifies everyone except whoever cancelled", async () => {
    const { mentor, team, members } = await setup(2);
    const confirmed = await createAppointment({ mentorId: mentor.id, teamId: team.id, studentId: members[0]!.id, status: "CONFIRMED", startsInMinutes: 24 * 60 });
    signInAs(members[0]!);
    expect(await cancelAppointmentAction(confirmed.id)).toEqual({ ok: true, data: undefined });
    const notified = await db.notification.findMany({ where: { type: "APPOINTMENT_CANCELLED" }, select: { userId: true } });
    expect(notified.map((n) => n.userId).sort()).toEqual([mentor.id, members[1]!.id].sort());
  });

  it("completing a held session records the team as attendees and grants the first mentoring badge", async () => {
    const { mentor, team, members } = await setup(2);
    const held = await createAppointment({ mentorId: mentor.id, teamId: team.id, studentId: members[0]!.id, status: "CONFIRMED", startsInMinutes: -90 });
    const upcoming = await createAppointment({ mentorId: mentor.id, teamId: team.id, studentId: members[0]!.id, status: "CONFIRMED", startsInMinutes: 24 * 60 });

    const otherMentor = await createUser({ role: "MENTOR" });
    signInAs(otherMentor);
    expect(await completeAppointmentAction(held.id)).toMatchObject({ ok: false, error: "Randevu bulunamadı." });

    signInAs(mentor);
    expect(await completeAppointmentAction(upcoming.id)).toMatchObject({ ok: false });
    expect(await completeAppointmentAction(held.id)).toEqual({ ok: true, data: undefined });
    await flushAfter();

    const attendees = await db.appointmentAttendee.findMany({ where: { appointmentId: held.id }, select: { userId: true } });
    expect(attendees.map((a) => a.userId).sort()).toEqual(members.map((m) => m.id).sort());
    // A member who later changes teams keeps the badge: it counts attendee rows, not the current team.
    const { team: newTeam } = await createTeam(0);
    await db.user.update({ where: { id: members[1]!.id }, data: { teamId: newTeam.id } });
    const { awardBadgesSafely } = await import("@/modules/engagement/application/badges.service");
    await awardBadgesSafely([members[1]!.id]);
    for (const member of members) {
      const codes = await db.userBadge.findMany({ where: { userId: member.id }, select: { badge: { select: { code: true } } } });
      expect(codes.map((c) => c.badge.code)).toEqual(["mentorluk_seansi_1"]);
    }
  });
});
