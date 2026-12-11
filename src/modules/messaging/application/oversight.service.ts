import "server-only";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";

/** One audit entry per admin and thread in this window: the page auto-refreshes while it is open. */
const VIEW_WINDOW_MS = 30 * 60_000;

/**
 * KVKK: an admin reading a conversation they are not part of ("Tüm platform") is recorded, so the participants'
 * private messages are never read without a trace. Never throws.
 */
export async function recordThreadOversight(adminId: string, threadId: string): Promise<void> {
  try {
    const recent = await db.auditLog.findFirst({
      where: { action: "message.thread_viewed_by_admin", actorId: adminId, targetId: threadId, createdAt: { gt: new Date(Date.now() - VIEW_WINDOW_MS) } },
      select: { id: true },
    });
    if (!recent) await recordAudit({ action: "message.thread_viewed_by_admin", actorId: adminId, targetType: "message_thread", targetId: threadId });
  } catch (error) {
    console.error("[messages] oversight audit failed", error instanceof Error ? error.name : error);
  }
}
