import { afterEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { POST as runCron } from "@/app/api/cron/route";
import { startThreadAction } from "@/modules/messaging/application/messaging.actions";
import { requireRole } from "@/server/auth/guards";
import { createCourse, createUser } from "./support/factories";
import { redirectOf, requestHeaders } from "./support/next";
import { signInAs } from "./support/session";

const SECRET = "test-cron-secret-0123456789abcdef-xyz";
const cron = (token?: string) =>
  runCron(new Request("http://localhost/api/cron", { method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {} }));

describe("scheduled jobs (P2-3)", () => {
  afterEach(() => {
    delete process.env.CRON_SECRET;
  });

  it("refuses to run without a long enough secret or with a wrong token", async () => {
    expect((await cron(SECRET)).status).toBe(503);
    process.env.CRON_SECRET = "too-short";
    expect((await cron("too-short")).status).toBe(503);
    process.env.CRON_SECRET = SECRET;
    expect((await cron()).status).toBe(401);
    expect((await cron(`${SECRET}x`)).status).toBe(401);
  });

  it("reminds every participant once about an assignment due soon and deletes expired reset links", async () => {
    process.env.CRON_SECRET = SECRET;
    const instructor = await createUser({ role: "INSTRUCTOR" });
    const [waiting, submitted, suspended] = [await createUser(), await createUser(), await createUser({ isActive: false })];
    const course = await createCourse({ instructorId: instructor.id, students: [waiting.id, submitted.id, suspended.id] });
    const assignment = await db.assignment.create({
      data: { courseId: course.id, title: "Hafta 1", description: "-", dueDate: new Date(Date.now() + 24 * 3_600_000) },
    });
    await db.submission.create({ data: { assignmentId: assignment.id, studentId: submitted.id, fileName: "a.pdf", fileUrl: "k" } });
    await db.passwordResetToken.createMany({
      data: [
        { userId: waiting.id, tokenHash: `old-${assignment.id}`, expiresAt: new Date(Date.now() - 3 * 86_400_000) },
        { userId: waiting.id, tokenHash: `new-${assignment.id}`, expiresAt: new Date(Date.now() + 3_600_000) },
      ],
    });

    const response = await cron(SECRET);
    expect(response.status).toBe(200);
    const { data } = (await response.json()) as { data: { results: Array<{ job: string; ok: boolean; count?: number }> } };
    expect(data.results.every((r) => r.ok)).toBe(true);
    expect(data.results.find((r) => r.job === "resetTokens")?.count).toBe(1);

    const reminders = await db.notification.findMany({ where: { type: "ASSIGNMENT_DUE", href: `/assignments/${assignment.id}` } });
    expect(reminders.map((n) => n.userId)).toEqual([waiting.id]);
    expect(await db.passwordResetToken.count({ where: { userId: waiting.id } })).toBe(1);

    await cron(SECRET);
    expect(await db.notification.count({ where: { type: "ASSIGNMENT_DUE", href: `/assignments/${assignment.id}` } })).toBe(1);
  });
});

describe("first-login password (P2-10)", () => {
  afterEach(() => {
    requestHeaders.delete("next-action");
  });

  it("blocks server actions until an admin-issued password is changed, but still renders pages", async () => {
    const student = await createUser();
    const receiver = await createUser();
    await db.user.update({ where: { id: student.id }, data: { mustChangePassword: true } });
    signInAs(student);

    expect((await requireRole("STUDENT")).id).toBe(student.id);
    requestHeaders.set("next-action", "abc123");
    expect(await redirectOf(() => startThreadAction({ receiverId: receiver.id, subject: "Merhaba", content: "Selam" }))).toBe("/profile#sifre");
    expect(await db.message.count({ where: { senderId: student.id } })).toBe(0);

    await db.user.update({ where: { id: student.id }, data: { mustChangePassword: false } });
    expect((await startThreadAction({ receiverId: receiver.id, subject: "Merhaba", content: "Selam" })).ok).toBe(true);
  });
});
