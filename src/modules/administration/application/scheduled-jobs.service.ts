import "server-only";
import { db } from "@/server/db";
import { emailDueReminders } from "@/modules/assignments/application/due-reminder-emails.service";
import { remindDueAssignments } from "@/modules/assignments/application/due-reminders.service";
import { awardBadgesSafely } from "@/modules/engagement/application/badges.service";
import { topUpTemplateSlots } from "@/modules/mentoring/application/weekly-availability.service";
import { buildRetentionReport } from "./retention-report.service";

/** Reset and invite links are kept a day past their expiry (support questions), then deleted. */
const RESET_TOKEN_GRACE_MS = 24 * 60 * 60 * 1000;

export interface JobResult {
  job: string;
  ok: boolean;
  /** Rows the job created, deleted or checked; what it counts is in the job's comment. */
  count?: number;
  ms: number;
  error?: string;
}

/**
 * The hourly jobs. Each is idempotent (safe to run again or concurrently with the request-time paths it backs up)
 * and isolated: one failing doesn't stop the rest.
 */
const JOBS: Record<string, () => Promise<number | void>> = {
  /** Notifications created for assignments due within 48 hours. */
  dueReminders: () => remindDueAssignments(),
  /** Those reminders e-mailed, once each. 0 while ASSIGNMENT_REMINDER_EMAILS is not "true" (the default). */
  dueReminderEmails: () => emailDueReminders(),
  /** Keeps mentors' weekly templates generated 28 days ahead, also when no participant browses mentors. */
  mentorSlots: () => topUpTemplateSlots(),
  /** Active participants re-synced: repairs a badge sync lost when the process restarted during `after()`. */
  badges: async () => {
    const students = await db.user.findMany({ where: { role: "STUDENT", isActive: true }, select: { id: true } });
    await awardBadgesSafely(students.map((s) => s.id));
    return students.length;
  },
  /** Expired password reset and invitation links deleted. */
  resetTokens: async () =>
    (await db.passwordResetToken.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - RESET_TOKEN_GRACE_MS) } } })).count,
  /** Dry run: rows past their KVKK retention period, counted only. Nothing is deleted or anonymised. */
  retentionDryRun: async () => (await buildRetentionReport()).dueTotal,
};

export async function runScheduledJobs(): Promise<JobResult[]> {
  const results: JobResult[] = [];
  for (const [job, run] of Object.entries(JOBS)) {
    const started = Date.now();
    try {
      const count = await run();
      results.push({ job, ok: true, ...(typeof count === "number" ? { count } : {}), ms: Date.now() - started });
    } catch (error) {
      console.error(`[cron] ${job} failed`, error);
      results.push({ job, ok: false, ms: Date.now() - started, error: error instanceof Error ? error.name : "Error" });
    }
  }
  return results;
}
