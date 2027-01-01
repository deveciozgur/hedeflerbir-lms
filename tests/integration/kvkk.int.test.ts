import { describe, expect, it } from "vitest";
import { render } from "@react-email/render";
import type { ReactElement } from "react";
import { db } from "@/server/db";
import { runScheduledJobs } from "@/modules/administration/application/scheduled-jobs.service";
import { buildRetentionReport } from "@/modules/administration/application/retention-report.service";
import { sendAccountInviteEmail } from "@/modules/identity/application/account-invite.service";
import { KVKK_PAGE_PATH } from "@/modules/identity/domain/kvkk";
import { createCourse, createTraining, createUser } from "./support/factories";
import { sentEmails } from "./support/next";

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;
const inYears = (years: number) => new Date(Date.now() + years * YEAR_MS);

/** Everything the report counts, as stored: if a "dry run" wrote anything, this changes. */
async function snapshot() {
  const [users, profiles, attendances, messages, notifications, audit] = await Promise.all([
    db.user.findMany({ orderBy: { id: "asc" } }),
    db.profile.findMany({ orderBy: { userId: "asc" } }),
    db.sessionAttendance.findMany({ orderBy: [{ sessionId: "asc" }, { studentId: "asc" }] }),
    db.message.findMany({ orderBy: { id: "asc" } }),
    db.notification.findMany({ orderBy: { id: "asc" } }),
    db.auditLog.findMany({ orderBy: { id: "asc" } }),
  ]);
  return JSON.stringify({ users, profiles, attendances, messages, notifications, audit });
}

describe("KVKK: invitation e-mail", () => {
  it("links to the KVKK notice page", async () => {
    sentEmails.length = 0;
    await sendAccountInviteEmail({ id: "u1", name: "Ayşe", email: "ayse@example.com" }, "http://localhost/reset-password?token=abc");
    expect(sentEmails).toHaveLength(1);
    const text = await render(sentEmails[0]!.react as ReactElement, { plainText: true });
    expect(text).toContain("KVKK Aydınlatma Metni");
    expect(text).toContain(KVKK_PAGE_PATH);
    expect(text).toContain("Şifremi belirle");
  });
});

describe("KVKK: retention report (dry run)", () => {
  it("counts what is past its period and changes nothing", async () => {
    const instructor = await createUser({ role: "INSTRUCTOR" });
    const [ayse, can] = [await createUser(), await createUser()];
    const course = await createCourse({ instructorId: instructor.id, students: [ayse.id, can.id], program: true });
    const training = await createTraining({ courseId: course.id, instructorId: instructor.id, startsInMinutes: -24 * 60 });
    await db.sessionAttendance.createMany({
      data: [
        { sessionId: training.id, studentId: ayse.id, status: "PRESENT" },
        { sessionId: training.id, studentId: can.id, status: "ABSENT" },
      ],
    });
    await db.message.create({ data: { senderId: ayse.id, receiverId: can.id, subject: "Merhaba", content: "Ödev hakkında" } });
    await db.notification.create({ data: { userId: ayse.id, type: "ASSIGNMENT_DUE", title: "Ödev teslimi yaklaşıyor" } });
    await db.auditLog.create({ data: { actorId: instructor.id, actorEmail: instructor.email, action: "test.event" } });

    const before = await snapshot();
    const students = await db.user.count({ where: { role: "STUDENT" } });
    const audits = await db.auditLog.count();

    // Today: the programme ended yesterday, nothing is due.
    const today = await buildRetentionReport();
    expect(today.dryRun).toBe(true);
    expect(today.programEnd).not.toBeNull();
    expect(today.dueTotal).toBe(0);
    expect(today.categories.find((c) => c.key === "account")).toMatchObject({ rows: students, due: 0, expired: false });

    // Eighteen months later: only messages and notifications (one year) are due.
    const later = await buildRetentionReport(inYears(1.5));
    const due = (report: typeof later) => Object.fromEntries(report.categories.map((c) => [c.key, c.due]));
    expect(due(later)).toMatchObject({ messages: 1, notifications: 1, account: 0, attendance: 0, audit: 0, certificates: 0 });

    // Three years later: everything but certificates (ten years).
    const muchLater = await buildRetentionReport(inYears(3));
    expect(due(muchLater)).toMatchObject({ account: students, attendance: 2, messages: 1, notifications: 1, audit: audits, certificates: 0 });
    expect(muchLater.dueTotal).toBe(students + 2 + 1 + 1 + audits);

    expect(await snapshot()).toBe(before);
  });

  it("runs with the hourly jobs as a count and still changes nothing", async () => {
    const before = await snapshot();
    const results = await runScheduledJobs();
    expect(results.find((r) => r.job === "retentionDryRun")).toMatchObject({ ok: true, count: 0 });
    // The other jobs may write (badges, slots); the rows retention is about must be untouched.
    const after = JSON.parse(await snapshot()) as { users: unknown; attendances: unknown; messages: unknown; audit: unknown };
    const earlier = JSON.parse(before) as typeof after;
    expect(after.users).toEqual(earlier.users);
    expect(after.attendances).toEqual(earlier.attendances);
    expect(after.messages).toEqual(earlier.messages);
    expect(after.audit).toEqual(earlier.audit);
  });
});
