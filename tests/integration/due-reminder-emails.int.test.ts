import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render } from "@react-email/render";
import type { ReactElement } from "react";
import { db } from "@/server/db";
import { runScheduledJobs } from "@/modules/administration/application/scheduled-jobs.service";
import { emailDueReminders } from "@/modules/assignments/application/due-reminder-emails.service";
import { remindDueAssignments } from "@/modules/assignments/application/due-reminders.service";
import { setEmailRemindersAction } from "@/modules/identity/application/profile.actions";
import { createCourse, createUser } from "./support/factories";
import { emailFailures, sentEmails } from "./support/next";
import { signInAs } from "./support/session";

/** A course with an assignment due in a day and `count` enrolled participants who haven't submitted. */
async function dueAssignment(count: number) {
  const instructor = await createUser({ role: "INSTRUCTOR" });
  const students = [];
  for (let i = 0; i < count; i++) students.push(await createUser());
  const course = await createCourse({ instructorId: instructor.id, students: students.map((s) => s.id) });
  const assignment = await db.assignment.create({
    data: { courseId: course.id, title: "Etki ölçümü raporu", description: "Test", dueDate: new Date(Date.now() + 24 * 3_600_000) },
  });
  return { assignment, students };
}

const emailedCount = (assignmentId: string) =>
  db.notification.count({ where: { type: "ASSIGNMENT_DUE", href: `/assignments/${assignmentId}`, emailedAt: { not: null } } });

describe("assignment reminder e-mails", () => {
  beforeEach(async () => {
    // Earlier tests share this database: close their assignments and settle their reminders, so each test only
    // sees what it creates.
    await db.assignment.updateMany({ data: { dueDate: new Date(Date.now() - 3_600_000) } });
    await db.notification.updateMany({ where: { type: "ASSIGNMENT_DUE", emailedAt: null }, data: { emailedAt: new Date() } });
    sentEmails.length = 0;
    emailFailures.remaining = 0;
    // sendEmail is recorded, not sent; this only makes emailDeliveryConfigured() true.
    process.env.SMTP_HOST = "smtp.test.invalid";
    process.env.ASSIGNMENT_REMINDER_EMAILS = "true";
  });

  afterEach(() => {
    delete process.env.SMTP_HOST;
    delete process.env.ASSIGNMENT_REMINDER_EMAILS;
  });

  it("is off by default: the hourly jobs create the notification and send no e-mail", async () => {
    delete process.env.ASSIGNMENT_REMINDER_EMAILS;
    const { assignment } = await dueAssignment(1);
    const results = await runScheduledJobs();
    expect(results.find((r) => r.job === "dueReminderEmails")).toMatchObject({ ok: true, count: 0 });
    expect(await db.notification.count({ where: { type: "ASSIGNMENT_DUE", href: `/assignments/${assignment.id}` } })).toBe(1);
    expect(sentEmails).toHaveLength(0);
    expect(await emailedCount(assignment.id)).toBe(0);
  });

  it("e-mails each reminder once when switched on, with a link to the assignment and to the opt-out", async () => {
    const { assignment, students } = await dueAssignment(2);
    await remindDueAssignments();

    expect(await emailDueReminders()).toBe(2);
    expect(sentEmails.map((m) => m.to).sort()).toEqual(students.map((s) => s.email).sort());
    expect(sentEmails[0]!.subject).toBe("Ödev teslimi yaklaşıyor: Etki ölçümü raporu");
    const text = await render(sentEmails[0]!.react as ReactElement, { plainText: true });
    expect(text).toContain(`/assignments/${assignment.id}`);
    expect(text).toContain("/profile#bildirimler");
    expect(await emailedCount(assignment.id)).toBe(2);

    // The next hourly run finds nothing left to send.
    expect(await emailDueReminders()).toBe(0);
    expect(sentEmails).toHaveLength(2);
  });

  it("skips people who opted out, suspended accounts and assignments already submitted", async () => {
    const { assignment, students } = await dueAssignment(4);
    const [keeps, optedOut, suspended, submitted] = students as [typeof students[number], typeof students[number], typeof students[number], typeof students[number]];
    await remindDueAssignments();

    signInAs(optedOut);
    expect((await setEmailRemindersAction(false)).ok).toBe(true);
    expect(await db.auditLog.count({ where: { action: "user.email_reminders_changed", actorId: optedOut.id } })).toBe(1);
    await db.user.update({ where: { id: suspended.id }, data: { isActive: false } });
    await db.submission.create({ data: { assignmentId: assignment.id, studentId: submitted.id, fileName: "rapor.pdf", fileUrl: "k" } });

    expect(await emailDueReminders()).toBe(1);
    expect(sentEmails.map((m) => m.to)).toEqual([keeps.email]);
  });

  it("does not mail a backlog: reminders older than 48 hours and past-due assignments are left alone", async () => {
    const { assignment } = await dueAssignment(2);
    await remindDueAssignments();
    const [old] = await db.notification.findMany({ where: { href: `/assignments/${assignment.id}` }, take: 1 });
    await db.notification.update({ where: { id: old!.id }, data: { createdAt: new Date(Date.now() - 49 * 3_600_000) } });

    expect(await emailDueReminders()).toBe(1);
    sentEmails.length = 0;

    const other = await dueAssignment(1);
    await remindDueAssignments();
    await db.assignment.update({ where: { id: other.assignment.id }, data: { dueDate: new Date(Date.now() - 60_000) } });
    expect(await emailDueReminders()).toBe(0);
    expect(sentEmails).toHaveLength(0);
  });

  it("gives the claim back when the provider keeps failing, so the next run retries", async () => {
    const { assignment, students } = await dueAssignment(1);
    await remindDueAssignments();

    emailFailures.remaining = 3; // all three attempts of this run
    expect(await emailDueReminders(new Date(), 1)).toBe(0);
    expect(await emailedCount(assignment.id)).toBe(0);

    expect(await emailDueReminders(new Date(), 1)).toBe(1);
    expect(sentEmails.map((m) => m.to)).toEqual([students[0]!.email]);
    expect(await emailedCount(assignment.id)).toBe(1);
  });

  it("sends nothing without an e-mail provider", async () => {
    delete process.env.SMTP_HOST;
    await dueAssignment(1);
    await remindDueAssignments();
    expect(await emailDueReminders()).toBe(0);
    expect(sentEmails).toHaveLength(0);
  });

  it("lets only participants change the preference, and only with a boolean", async () => {
    const student = await createUser();
    signInAs(student);
    expect((await setEmailRemindersAction("no")).ok).toBe(false);
    expect((await setEmailRemindersAction(false)).ok).toBe(true);
    expect((await db.user.findUniqueOrThrow({ where: { id: student.id } })).emailReminders).toBe(false);
    expect((await setEmailRemindersAction(true)).ok).toBe(true);
    expect((await db.user.findUniqueOrThrow({ where: { id: student.id } })).emailReminders).toBe(true);
  });
});
