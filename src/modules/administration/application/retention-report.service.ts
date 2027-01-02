import "server-only";
import { db } from "@/server/db";
import { retentionStatus, type RetentionKey, type RetentionStatus } from "@/modules/identity/domain/retention";

export interface RetentionReportRow extends RetentionStatus {
  /** Rows the category holds today. */
  rows: number;
  /** Rows past their retention period: what an anonymisation run would touch. 0 until the deadline passes. */
  due: number;
}

export interface RetentionReport {
  /** Always true: this service only counts. No code path here (or anywhere else) deletes or anonymises. */
  dryRun: true;
  generatedAt: Date;
  /** End of the last live training in a non-DRAFT course; the retention clock starts here. */
  programEnd: Date | null;
  categories: RetentionReportRow[];
  dueTotal: number;
}

const yearsBefore = (now: Date, years: number) => {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(now.getUTCFullYear() - years);
  return cutoff;
};

/** When the programme ended: the end of its last live training (DRAFT courses are not part of the programme). */
async function findProgramEnd(): Promise<Date | null> {
  const last = await db.courseSession.findFirst({
    where: { course: { status: { not: "DRAFT" } } },
    orderBy: { scheduleDate: "desc" },
    select: { scheduleDate: true, durationMinutes: true },
  });
  return last ? new Date(last.scheduleDate.getTime() + last.durationMinutes * 60_000) : null;
}

/**
 * Retention in dry-run mode (KVKK decision of 1 Jan 2027, periods in `identity/domain/retention.ts`): for every
 * category, how many rows exist and how many are past their period. It reads only; the anonymisation itself is
 * not written yet: nothing falls due before a year after the programme ends.
 *
 * "Account" counts participant accounts; staff accounts (instructors, mentors, admins) are outside this rule.
 * Messages, notifications and audit entries carry their own date: one written after the programme ended is due
 * only when it is itself older than the period.
 */
export async function buildRetentionReport(now: Date = new Date()): Promise<RetentionReport> {
  const programEnd = await findProgramEnd();
  const status = retentionStatus(programEnd, now);
  const olderThan = (key: RetentionKey) => ({ createdAt: { lt: yearsBefore(now, status.find((s) => s.key === key)!.years) } });

  const [account, attendance, assignments, mentoring, messages, notifications, audit, certificates, oldMessages, oldNotifications, oldAudit] =
    await Promise.all([
      db.user.count({ where: { role: "STUDENT", erasedAt: null } }),
      db.sessionAttendance.count(),
      db.submission.count(),
      db.appointment.count(),
      db.message.count(),
      db.notification.count(),
      db.auditLog.count(),
      db.certificate.count(),
      db.message.count({ where: olderThan("messages") }),
      db.notification.count({ where: olderThan("notifications") }),
      db.auditLog.count({ where: olderThan("audit") }),
    ]);

  const rows: Record<RetentionKey, number> = { account, attendance, assignments, mentoring, messages, notifications, audit, certificates };
  const dated: Partial<Record<RetentionKey, number>> = { messages: oldMessages, notifications: oldNotifications, audit: oldAudit };

  const categories = status.map((s) => ({ ...s, rows: rows[s.key], due: s.expired ? (dated[s.key] ?? rows[s.key]) : 0 }));
  return { dryRun: true, generatedAt: now, programEnd, categories, dueTotal: categories.reduce((sum, c) => sum + c.due, 0) };
}

