"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { requireRole } from "@/server/auth/guards";
import { getStorage } from "@/server/storage";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { RATE_LIMITED_MESSAGE, rateLimited } from "@/server/rate-limit";
import { avatarKey, avatarUrlFor, keyFromAvatarUrl, sniffImage, validateAvatar } from "../domain/avatar-policy";
import { adminProfileSchema, compactSocialLinks, expertProfileSchema, studentProfileSchema } from "../domain/profile";
import { ROLES } from "../domain/role";

/** Profile data shows up in shells, directories and inboxes — refresh everything. */
const revalidateEverywhere = () => revalidatePath("/", "layout");

export async function updateStudentProfileAction(input: unknown): Promise<ActionResult> {
  const user = await requireRole("STUDENT");
  const parsed = studentProfileSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);

  const { name, surname, bio, goals, school, department, city } = parsed.data;
  const profile = { bio: bio || null, goals: goals || null, school: school || null, department: department || null, city: city || null };
  await db.user.update({
    where: { id: user.id },
    data: { name, surname, profile: { upsert: { create: profile, update: profile } } },
  });
  revalidateEverywhere();
  return ok(undefined);
}

/** The participant's own switch for e-mailed assignment reminders (profile page, "E-posta tercihleri"). */
export async function setEmailRemindersAction(enabled: unknown): Promise<ActionResult> {
  const user = await requireRole("STUDENT");
  if (typeof enabled !== "boolean") return fail("Geçersiz tercih.");
  const changed = await db.user.updateMany({ where: { id: user.id, emailReminders: !enabled }, data: { emailReminders: enabled } });
  if (changed.count > 0) {
    await recordAudit({ action: "user.email_reminders_changed", actorId: user.id, targetType: "User", targetId: user.id, metadata: { enabled } });
  }
  revalidatePath("/profile");
  return ok(undefined);
}

export async function updateExpertProfileAction(input: unknown): Promise<ActionResult> {
  const user = await requireRole("INSTRUCTOR", "MENTOR");
  const parsed = expertProfileSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);

  const { name, surname, bio, title, expertiseArea, socialLinks } = parsed.data;
  const profile = {
    bio: bio || null,
    title: title || null,
    expertiseArea: expertiseArea || null,
    socialLinks: compactSocialLinks(socialLinks),
  };
  await db.user.update({
    where: { id: user.id },
    data: { name, surname, profile: { upsert: { create: profile, update: profile } } },
  });
  revalidateEverywhere();
  return ok(undefined);
}

export async function updateAdminProfileAction(input: unknown): Promise<ActionResult> {
  const user = await requireRole("ADMIN");
  const parsed = adminProfileSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);

  await db.user.update({ where: { id: user.id }, data: parsed.data });
  revalidateEverywhere();
  return ok(undefined);
}

export async function uploadAvatarAction(formData: FormData): Promise<ActionResult<{ avatarUrl: string }>> {
  const user = await requireRole(...ROLES);
  if (rateLimited("upload", user.id)) return fail(RATE_LIMITED_MESSAGE);
  const file = formData.get("avatar");
  if (!(file instanceof File)) return fail("Bir görsel seçin.");

  const declared = validateAvatar(file);
  if (!declared.ok) return fail(declared.error);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const actualType = sniffImage(bytes);
  if (!actualType) return fail("Dosya geçerli bir PNG, JPG veya WEBP görsel değil.");
  const verified = validateAvatar({ type: actualType, size: bytes.length });
  if (!verified.ok) return fail(verified.error);

  const storage = getStorage();
  const key = avatarKey(user.id, Date.now(), verified.extension);
  await storage.put(key, bytes, actualType);

  const previous = await db.user.findUnique({ where: { id: user.id }, select: { avatarUrl: true } });
  const avatarUrl = avatarUrlFor(key);
  await db.user.update({ where: { id: user.id }, data: { avatarUrl } });

  const oldKey = keyFromAvatarUrl(previous?.avatarUrl ?? null);
  if (oldKey && oldKey !== key) await storage.delete(oldKey).catch((e: unknown) => console.warn("Old avatar cleanup failed", e));

  revalidateEverywhere();
  return ok({ avatarUrl });
}

export async function removeAvatarAction(): Promise<ActionResult> {
  const user = await requireRole(...ROLES);
  const current = await db.user.findUnique({ where: { id: user.id }, select: { avatarUrl: true } });
  await db.user.update({ where: { id: user.id }, data: { avatarUrl: null } });

  const key = keyFromAvatarUrl(current?.avatarUrl ?? null);
  if (key) await getStorage().delete(key).catch((e: unknown) => console.warn("Avatar cleanup failed", e));

  revalidateEverywhere();
  return ok(undefined);
}
