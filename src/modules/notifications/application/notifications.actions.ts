"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/server/db";
import { requireRole } from "@/server/auth/guards";
import { recordId } from "@/lib/ids";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { ROLES } from "@/modules/identity/domain/role";

export async function markNotificationReadAction(notificationId: unknown): Promise<ActionResult> {
  const user = await requireRole(...ROLES);
  const id = recordId(notificationId);
  if (!id) return fail("Geçersiz bildirim.");

  await db.notification.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
  return ok(undefined);
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const user = await requireRole(...ROLES);
  await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
  return ok(undefined);
}
