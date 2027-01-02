import "server-only";
import { db } from "@/server/db";
import { mapPool, retry } from "@/lib/concurrency";
import { formatFullDateTime } from "@/lib/format";
import { recordId } from "@/lib/ids";
import { maskEmail, maskEmailsIn } from "@/modules/identity/domain/login-throttle";
import { appUrl, emailDeliveryConfigured, sendEmail } from "@/server/email";
import { TransactionalEmail } from "@/server/email/templates/transactional-email";

/** Only reminders created recently are e-mailed: switching the feature on must not mail a backlog. */
const FRESH_MS = 48 * 60 * 60 * 1000;
const CONCURRENCY = 3;
const ATTEMPTS = 3;
const RETRY_DELAY_MS = 2_000;
const HREF_PREFIX = "/assignments/";

/**
 * Off unless ASSIGNMENT_REMINDER_EMAILS=true. No prior permission is asked for: a notice to a current member, without
 * any promotion (commercial e-mail regulation art. 6/2), so keep the e-mail free of promotion. Turn it on in hPanel
 * only where KVKK notice version 2027-01-02 or later is live: that version covers these e-mails.
 */
export const reminderEmailsEnabled = () => process.env.ASSIGNMENT_REMINDER_EMAILS?.trim().toLowerCase() === "true";

interface Reminder {
  notificationId: string;
  to: { name: string; email: string };
  assignment: { id: string; title: string; dueDate: Date };
}

function sendReminderEmail({ to, assignment }: Reminder) {
  return sendEmail({
    to: to.email,
    subject: `Ödev teslimi yaklaşıyor: ${assignment.title}`,
    react: (
      <TransactionalEmail
        preview={`${assignment.title} için son teslim yaklaşıyor`}
        heading="Ödev teslimi yaklaşıyor"
        greeting={`Merhaba ${to.name},`}
        intro="Aşağıdaki ödevi henüz teslim etmedin ve son teslim tarihine 48 saatten az kaldı."
        details={[
          { label: "Ödev", value: assignment.title },
          { label: "Son teslim", value: formatFullDateTime(assignment.dueDate) },
        ]}
        cta={{ label: "Ödeve git", href: appUrl(`${HREF_PREFIX}${assignment.id}`) }}
        footnote={{
          text: "Bu hatırlatmaları e-postayla almak istemiyorsan profil sayfandan kapatabilirsin:",
          link: { label: "E-posta tercihleri", href: appUrl("/profile#bildirimler") },
        }}
      />
    ),
  });
}

/**
 * E-mails the "assignment due soon" reminders that `remindDueAssignments()` created as in-app notifications.
 * Run from the hourly job only (never from the dashboard: someone looking at it needs no e-mail).
 *
 * One e-mail per reminder: each notification is claimed with a conditional update on `emailedAt` before sending,
 * so two overlapping runs can't both send it. A send that still fails after the retries gives the claim back and
 * the next run tries again while the assignment is open. Skipped: people who switched the e-mails off, suspended
 * accounts, assignments already submitted or past due, and reminders older than 48 hours.
 * Returns the number of e-mails sent.
 */
export async function emailDueReminders(now: Date = new Date(), retryDelayMs = RETRY_DELAY_MS): Promise<number> {
  if (!reminderEmailsEnabled() || !emailDeliveryConfigured()) return 0;

  const pending = await db.notification.findMany({
    where: {
      type: "ASSIGNMENT_DUE",
      emailedAt: null,
      createdAt: { gt: new Date(now.getTime() - FRESH_MS) },
      href: { startsWith: HREF_PREFIX },
      user: { isActive: true, role: "STUDENT", emailReminders: true },
    },
    select: { id: true, href: true, userId: true, user: { select: { name: true, email: true } } },
    orderBy: { createdAt: "asc" },
  });
  if (pending.length === 0) return 0;

  const assignmentIdOf = (href: string | null) => recordId(href?.slice(HREF_PREFIX.length));
  const assignments = await db.assignment.findMany({
    where: { id: { in: [...new Set(pending.map((n) => assignmentIdOf(n.href)).filter(Boolean))] }, dueDate: { gt: now } },
    select: { id: true, title: true, dueDate: true, submissions: { where: { studentId: { in: [...new Set(pending.map((n) => n.userId))] } }, select: { studentId: true } } },
  });
  const open = new Map(assignments.map((a) => [a.id, { ...a, submitted: new Set(a.submissions.map((s) => s.studentId)) }]));

  const reminders = pending.flatMap((n): Reminder[] => {
    const assignment = open.get(assignmentIdOf(n.href));
    if (!assignment || assignment.submitted.has(n.userId)) return [];
    return [{ notificationId: n.id, to: n.user, assignment: { id: assignment.id, title: assignment.title, dueDate: assignment.dueDate } }];
  });

  const sent = await mapPool(reminders, CONCURRENCY, async (reminder) => {
    const claim = await db.notification.updateMany({ where: { id: reminder.notificationId, emailedAt: null }, data: { emailedAt: now } });
    if (claim.count === 0) return false;
    try {
      await retry(() => sendReminderEmail(reminder), ATTEMPTS, retryDelayMs);
      return true;
    } catch (error) {
      await db.notification.updateMany({ where: { id: reminder.notificationId }, data: { emailedAt: null } });
      const reason = maskEmailsIn(error instanceof Error ? error.message : String(error));
      console.error(`[due-reminders] e-mail to ${maskEmail(reminder.to.email)} failed: ${reason}`);
      return false;
    }
  });
  return sent.filter(Boolean).length;
}
