"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { recordId } from "@/lib/ids";
import { recordAudit } from "@/server/audit";
import { requireRole } from "@/server/auth/guards";
import { erasePerson } from "./person-data.service";

/** Erases a suspended participant's personal data for good, after the admin typed the person's full name. */
export async function erasePersonDataAction(userId: unknown, typedName: unknown): Promise<ActionResult<{ filesFailed: number }>> {
  const admin = await requireRole("ADMIN");
  const name = z.string().max(300).safeParse(typedName);
  const id = recordId(userId);
  if (!id || !name.success) return fail("Geçersiz istek.");

  const result = await erasePerson(id, name.data);
  if (!result.ok) return fail(result.reason);

  await recordAudit({
    action: "user.data_erased",
    actorId: admin.id,
    targetType: "user",
    targetId: id,
    metadata: { files: result.files, filesFailed: result.filesFailed, messages: result.messages },
  });
  revalidatePath("/admin", "layout");
  return ok({ filesFailed: result.filesFailed });
}
