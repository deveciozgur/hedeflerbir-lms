import { describe, expect, it } from "vitest";
import { db, isRestrictViolation } from "@/server/db";
import { deleteTeamAction, saveTeamAction } from "@/modules/people/application/teams.actions";
import { scheduleSessionAction } from "@/modules/mentoring/application/session-scheduling.actions";
import { recordThreadOversight } from "@/modules/messaging/application/oversight.service";
import { GET as exportReport } from "@/app/api/admin/exports/route";
import { createAppointment, createCourse, createTeam, createTraining, createUser } from "./support/factories";
import { signInAs } from "./support/session";

describe("data integrity (P2-7)", () => {
  it("refuses to delete a team with session history; one whose sessions were all withdrawn can go", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const mentor = await createUser({ role: "MENTOR" });
    signInAs(admin);

    const held = await createTeam(1);
    await createAppointment({ mentorId: mentor.id, teamId: held.team.id, studentId: held.members[0]!.id, status: "COMPLETED", startsInMinutes: -600 });
    expect(await deleteTeamAction(held.team.id)).toMatchObject({ ok: false });
    expect(await db.team.count({ where: { id: held.team.id } })).toBe(1);

    const withdrawn = await createTeam(1);
    await createAppointment({ mentorId: mentor.id, teamId: withdrawn.team.id, studentId: withdrawn.members[0]!.id, status: "CANCELLED", startsInMinutes: 600 });
    expect(await deleteTeamAction(withdrawn.team.id)).toEqual({ ok: true, data: undefined });
  });

  it("checks team members under the admins lock: a suspended participant can't be added", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const active = await createUser();
    const suspended = await createUser({ isActive: false });
    signInAs(admin);
    const result = await saveTeamAction(null, { name: "Kilit Takımı", focusArea: "", memberIds: [active.id, suspended.id], representativeId: active.id });
    expect(result).toMatchObject({ ok: false, error: "Seçilen üyelerden biri bulunamadı." });
    expect(await db.team.count({ where: { name: "Kilit Takımı" } })).toBe(0);
    expect((await saveTeamAction(null, { name: "Kilit Takımı", focusArea: "", memberIds: [active.id], representativeId: active.id })).ok).toBe(true);
  });

  it("never stretches a slot that has cancelled history to a new length (DB-9)", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const mentor = await createUser({ role: "MENTOR" });
    const { team, members } = await createTeam(1);
    signInAs(admin);
    const start = new Date(Math.ceil((Date.now() + 50 * 3_600_000) / 60_000) * 60_000);
    const old = await createAppointment({ mentorId: mentor.id, teamId: team.id, studentId: members[0]!.id, status: "CANCELLED", startsInMinutes: 0 });
    await db.mentorSlot.update({ where: { id: old.slotId }, data: { startTime: start, endTime: new Date(start.getTime() + 45 * 60_000) } });
    const input = (durationMinutes: number) => ({ mentorId: mentor.id, teamId: team.id, start: start.toISOString(), durationMinutes, meetingLink: "", notes: "", adminNotes: "" });

    expect(await scheduleSessionAction(input(90))).toMatchObject({ ok: false });
    expect((await db.mentorSlot.findUniqueOrThrow({ where: { id: old.slotId } })).endTime).toEqual(new Date(start.getTime() + 45 * 60_000));
    expect((await scheduleSessionAction(input(45))).ok).toBe(true);
  });

  it("a hard delete of a user with roll calls fails instead of erasing them (DB-6)", async () => {
    const instructor = await createUser({ role: "INSTRUCTOR" });
    const student = await createUser();
    const course = await createCourse({ instructorId: instructor.id, students: [student.id] });
    const training = await createTraining({ courseId: course.id });
    await db.sessionAttendance.create({ data: { sessionId: training.id, studentId: student.id, status: "PRESENT" } });
    const error = await db.user.delete({ where: { id: student.id } }).then(() => null, (e: unknown) => e);
    expect(isRestrictViolation(error)).toBe(true);
    expect(await db.sessionAttendance.count({ where: { studentId: student.id } })).toBe(1);
  });

  it("refuses a second account whose e-mail differs only in case (DB-4)", async () => {
    await createUser({ email: "ayni.kisi@example.com" });
    await expect(createUser({ email: "Ayni.Kisi@example.com" })).rejects.toMatchObject({ code: "P2002" });
  });
});

describe("KVKK audit trail (P2-8)", () => {
  it("records each personal-data export with its dataset, format and row count", async () => {
    const admin = await createUser({ role: "ADMIN" });
    await createUser();
    signInAs(admin);
    const response = await exportReport(new Request("http://localhost/api/admin/exports?dataset=participants&format=csv"));
    expect(response.status).toBe(200);
    const audit = await db.auditLog.findFirstOrThrow({ where: { action: "export.downloaded", actorId: admin.id } });
    expect(audit.metadata).toMatchObject({ dataset: "participants", format: "csv" });
    expect(typeof (audit.metadata as { rows?: unknown }).rows).toBe("number");
  });

  it("records an admin reading someone else's thread once per half hour", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const [a, b] = [await createUser(), await createUser()];
    const thread = await db.message.create({ data: { senderId: a.id, receiverId: b.id, subject: "Özel", content: "Merhaba" } });
    await recordThreadOversight(admin.id, thread.id);
    await recordThreadOversight(admin.id, thread.id);
    expect(await db.auditLog.count({ where: { action: "message.thread_viewed_by_admin", actorId: admin.id, targetId: thread.id } })).toBe(1);
  });
});
