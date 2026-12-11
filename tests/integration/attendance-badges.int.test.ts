import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { saveAttendanceAction } from "@/modules/learning/application/learning.actions";
import { awardBadgesSafely, setBadge } from "@/modules/engagement/application/badges.service";
import { createCourse, createTraining, createUser } from "./support/factories";
import { flushAfter } from "./support/next";
import { signInAs } from "./support/session";

const BADGE = "girisimcilik";

const badgeCodes = async (userId: string) =>
  (await db.userBadge.findMany({ where: { userId }, select: { badge: { select: { code: true } } } })).map((b) => b.badge.code).sort();
const badgeNotifications = (userId: string) => db.notification.count({ where: { userId, title: { startsWith: "Yeni rozet" } } });

async function setup(studentCount = 3) {
  const instructor = await createUser({ role: "INSTRUCTOR" });
  const students = await Promise.all(Array.from({ length: studentCount }, () => createUser()));
  const course = await createCourse({ instructorId: instructor.id, students: students.map((s) => s.id) });
  const training = await createTraining({ courseId: course.id, badgeCode: BADGE });
  return { instructor, students, course, training };
}

describe("roll call (saveAttendanceAction) and the badge sync", () => {
  it("saves the first roll call, then grants the training badge once with a notification", async () => {
    const { instructor, students, training } = await setup();
    signInAs(instructor);
    const [a, b, c] = students;
    const result = await saveAttendanceAction({
      sessionId: training.id,
      records: [
        { studentId: a!.id, status: "PRESENT" },
        { studentId: b!.id, status: "ABSENT" },
        { studentId: c!.id, status: "EXCUSED" },
      ],
    });
    expect(result).toEqual({ ok: true, data: { saved: 3 } });
    await flushAfter();

    expect(await badgeCodes(a!.id)).toEqual([BADGE]);
    expect(await badgeCodes(b!.id)).toEqual([]);
    expect(await badgeNotifications(a!.id)).toBe(1);
    const audit = await db.auditLog.findFirstOrThrow({ where: { action: "attendance.saved", targetId: training.id } });
    expect(audit.metadata).toMatchObject({ changed: 3, present: 1, absent: 1, excused: 1 });
  });

  it("writes only changed rows; a correction to ABSENT takes back the rule badge but never a manual one", async () => {
    const { students, training } = await setup(2);
    const admin = await createUser({ role: "ADMIN" });
    signInAs(admin);
    const [a, b] = students;
    await saveAttendanceAction({ sessionId: training.id, records: students.map((s) => ({ studentId: s.id, status: "PRESENT" })) });
    await flushAfter();
    await setBadge(b!.id, "sosyal_inovasyon", true); // admin-given

    const resend = await saveAttendanceAction({ sessionId: training.id, records: students.map((s) => ({ studentId: s.id, status: "PRESENT" })) });
    expect(resend).toEqual({ ok: true, data: { saved: 0 } });

    const fix = await saveAttendanceAction({
      sessionId: training.id,
      records: [
        { studentId: a!.id, status: "PRESENT" },
        { studentId: b!.id, status: "ABSENT" },
      ],
    });
    expect(fix).toEqual({ ok: true, data: { saved: 1 } });
    await flushAfter();
    expect(await badgeCodes(a!.id)).toEqual([BADGE]);
    expect(await badgeCodes(b!.id)).toEqual(["sosyal_inovasyon"]);
    expect(await db.sessionAttendance.count({ where: { sessionId: training.id } })).toBe(2);
  });

  it("ignores people who aren't enrolled and refuses another instructor's training or a future one", async () => {
    const { students, training, course } = await setup(1);
    const outsider = await createUser();
    const otherInstructor = await createUser({ role: "INSTRUCTOR" });
    const admin = await createUser({ role: "ADMIN" });

    signInAs(otherInstructor);
    expect(await saveAttendanceAction({ sessionId: training.id, records: [] })).toMatchObject({ ok: false, error: "Oturum bulunamadı." });

    signInAs(admin);
    const result = await saveAttendanceAction({
      sessionId: training.id,
      records: [
        { studentId: students[0]!.id, status: "PRESENT" },
        { studentId: outsider.id, status: "PRESENT" },
      ],
    });
    expect(result).toEqual({ ok: true, data: { saved: 1 } });
    expect(await db.sessionAttendance.count({ where: { studentId: outsider.id } })).toBe(0);

    const future = await createTraining({ courseId: course.id, startsInMinutes: 60 });
    expect(await saveAttendanceAction({ sessionId: future.id, records: [] })).toMatchObject({ ok: false });
  });

  it("lets the training's own instructor take the roll call of a programme course they don't own", async () => {
    const owner = await createUser({ role: "INSTRUCTOR" });
    const guest = await createUser({ role: "INSTRUCTOR" });
    const student = await createUser();
    const course = await createCourse({ instructorId: owner.id, students: [student.id], program: true });
    const training = await createTraining({ courseId: course.id, instructorId: guest.id });
    signInAs(guest);
    expect(await saveAttendanceAction({ sessionId: training.id, records: [{ studentId: student.id, status: "PRESENT" }] })).toEqual({ ok: true, data: { saved: 1 } });
    await db.course.delete({ where: { id: course.id } }).catch(() => undefined); // frees the programme slug for other tests
  });

  it("two syncs at once grant and notify a badge only once (badges:sync lock)", async () => {
    const { instructor, students, training } = await setup(1);
    const student = students[0]!;
    await db.sessionAttendance.create({ data: { sessionId: training.id, studentId: student.id, status: "PRESENT" } });
    signInAs(instructor);
    await Promise.all([awardBadgesSafely([student.id]), awardBadgesSafely([student.id]), awardBadgesSafely([student.id])]);
    expect(await badgeCodes(student.id)).toEqual([BADGE]);
    expect(await badgeNotifications(student.id)).toBe(1);
  });
});
