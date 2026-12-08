"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { requireRole } from "@/server/auth/guards";
import { recordAudit } from "@/server/audit";
import { emailDeliveryConfigured } from "@/server/email";
import { createInviteLink, sendAccountInviteEmail } from "@/modules/identity/application/account-invite.service";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import type { Role } from "@/modules/identity/domain/role";
import {
  activationSchema,
  adminPasswordResetSchema,
  canChangeRole,
  canSetActive,
  createUserSchema,
  generateTemporaryPassword,
  roleChangeSchema,
} from "../domain/user-admin";
import { IMPORT_CHUNK_SIZE, parseUserCsv, type ImportRow } from "../domain/user-import";
import { enrollInProgram } from "@/modules/learning/application/program.service";
import { teamCleanupFor } from "@/modules/people/domain/team-membership";
import { ownedCourseWhere } from "@/modules/learning/domain/program";

const activeAdminCount = () => db.user.count({ where: { role: "ADMIN", isActive: true } });

const loadTarget = (userId: string) =>
  db.user.findUnique({ where: { id: userId }, select: { id: true, role: true, isActive: true, teamId: true } });

/**
 * Writes an admin's account change together with the team invariants (`people/domain/team-membership.ts`):
 * a former participant leaves their team, and a suspended or former participant stops being its representative.
 */
async function updateAccount(target: { id: string; teamId: string | null }, next: { role: Role; isActive: boolean }) {
  const { leaveTeam, dropRepresentative } = teamCleanupFor(next);
  const update = db.user.update({
    where: { id: target.id },
    data: { role: next.role, isActive: next.isActive, ...(leaveTeam ? { teamId: null } : {}) },
  });
  if (!dropRepresentative) {
    await update;
    return { leftTeamId: null, representativeCleared: false };
  }
  const [, cleared] = await db.$transaction([update, db.team.updateMany({ where: { representativeId: target.id }, data: { representativeId: null } })]);
  return { leftTeamId: leaveTeam ? target.teamId : null, representativeCleared: cleared.count > 0 };
}

/** Audit metadata for the team side of an account change; empty when nothing changed. */
const teamChangeMetadata = (change: Awaited<ReturnType<typeof updateAccount>>) => ({
  ...(change.leftTeamId ? { leftTeamId: change.leftTeamId } : {}),
  ...(change.representativeCleared ? { representativeCleared: true } : {}),
});

/** Data-dependent guards: a role can't be removed while the user still owns work tied to it. */
async function roleDependencyError(userId: string, from: Role): Promise<string | null> {
  if (from === "INSTRUCTOR" && (await db.course.count({ where: ownedCourseWhere(userId) })) > 0) {
    return "Bu eğitmenin atanmış eğitimleri var. Önce eğitimleri başka bir eğitmene atayın.";
  }
  if (
    from === "MENTOR" &&
    (await db.appointment.count({ where: { mentorId: userId, status: { in: ["PENDING", "CONFIRMED"] }, slot: { startTime: { gt: new Date() } } } })) > 0
  ) {
    return "Bu mentorun yaklaşan ya da onay bekleyen seansları var. Önce seansları iptal edin.";
  }
  return null;
}

export async function createUserAction(input: unknown): Promise<ActionResult<{ temporaryPassword: string }>> {
  const admin = await requireRole("ADMIN");
  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);

  // Case-insensitive: Postgres' unique index is case-sensitive, so a legacy "Ali@X.com" would otherwise get a twin.
  if (await db.user.findFirst({ where: { email: { equals: parsed.data.email, mode: "insensitive" } }, select: { id: true } })) {
    return fail("Bu e-posta ile kayıtlı bir kullanıcı zaten var.", { email: ["Bu e-posta kullanımda."] });
  }

  const temporaryPassword = generateTemporaryPassword();
  const created = await db.user.create({
    data: { ...parsed.data, passwordHash: await bcrypt.hash(temporaryPassword, 12), mustChangePassword: true, profile: { create: {} } },
    select: { id: true },
  });
  if (parsed.data.role === "STUDENT") await enrollInProgram([created.id]);
  await recordAudit({
    action: "user.created",
    actorId: admin.id,
    targetType: "user",
    targetId: created.id,
    metadata: { email: parsed.data.email, role: parsed.data.role },
  });

  revalidatePath("/admin/users");
  return ok({ temporaryPassword });
}

export async function changeRoleAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole("ADMIN");
  const parsed = roleChangeSchema.safeParse(input);
  if (!parsed.success) return fail("Geçersiz istek.");

  const target = await loadTarget(parsed.data.userId);
  if (!target) return fail("Kullanıcı bulunamadı.");

  const eligibility = canChangeRole({ actorId: admin.id, target, activeAdminCount: await activeAdminCount() }, parsed.data.role);
  if (!eligibility.allowed) return fail(eligibility.reason);

  const dependency = await roleDependencyError(target.id, target.role);
  if (dependency) return fail(dependency);

  const change = await updateAccount(target, { role: parsed.data.role, isActive: target.isActive });
  await recordAudit({
    action: "user.role_changed",
    actorId: admin.id,
    targetType: "user",
    targetId: target.id,
    metadata: { from: target.role, to: parsed.data.role, ...teamChangeMetadata(change) },
  });
  revalidatePath("/admin", "layout");
  return ok(undefined);
}

export async function setUserActiveAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole("ADMIN");
  const parsed = activationSchema.safeParse(input);
  if (!parsed.success) return fail("Geçersiz istek.");

  const target = await loadTarget(parsed.data.userId);
  if (!target) return fail("Kullanıcı bulunamadı.");

  const eligibility = canSetActive({ actorId: admin.id, target, activeAdminCount: await activeAdminCount() }, parsed.data.active);
  if (!eligibility.allowed) return fail(eligibility.reason);

  // Suspended users are signed out on their next request: getViewer() redirects inactive accounts to /logout.
  const change = await updateAccount(target, { role: target.role, isActive: parsed.data.active });
  await recordAudit({
    action: parsed.data.active ? "user.activated" : "user.deactivated",
    actorId: admin.id,
    targetType: "user",
    targetId: target.id,
    metadata: teamChangeMetadata(change),
  });
  revalidatePath("/admin", "layout");
  return ok(undefined);
}

/**
 * Emergency reset when the e-mail link can't be used: sets a temporary password (the admin's or a generated one),
 * reminds the user to change it on first login, signs out their sessions and voids pending reset links.
 * The password is returned once to the admin and is never stored or logged in plain text.
 */
export async function resetUserPasswordAction(input: unknown): Promise<ActionResult<{ temporaryPassword: string }>> {
  const admin = await requireRole("ADMIN");
  const parsed = adminPasswordResetSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);

  const target = await db.user.findUnique({ where: { id: parsed.data.userId }, select: { id: true, email: true } });
  if (!target) return fail("Kullanıcı bulunamadı.");
  if (target.id === admin.id) return fail("Kendi şifreni Profil sayfasından değiştirebilirsin.");

  const generated = !parsed.data.password;
  const temporaryPassword = parsed.data.password || generateTemporaryPassword();
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);
  const now = new Date();
  await db.$transaction([
    db.user.update({
      where: { id: target.id },
      data: { passwordHash, mustChangePassword: true, sessionVersion: { increment: 1 } },
    }),
    db.passwordResetToken.updateMany({ where: { userId: target.id, usedAt: null }, data: { usedAt: now } }),
  ]);
  await recordAudit({
    action: "user.password_reset_by_admin",
    actorId: admin.id,
    targetType: "user",
    targetId: target.id,
    metadata: { email: target.email, generated },
  });

  revalidatePath("/admin/users");
  return ok({ temporaryPassword });
}

export interface ImportUsersResult {
  created: number;
  /** E-mails already registered; never overwritten. */
  skippedExisting: string[];
  errors: Array<{ line: number; message: string }>;
  /** Only when e-mail delivery is not configured: links the admin must share manually. */
  inviteLinks: Array<{ email: string; link: string }>;
  /** Accounts created with the password from the CSV (no invitation needed). */
  withPassword: number;
}

/** Creates one account; rows with a CSV password get it bcrypt-hashed, the rest are invited. */
async function createImportedUser(row: ImportRow) {
  const passwordHash = row.password ? await bcrypt.hash(row.password, 12) : null;
  return db.user.create({
    data: { name: row.name, surname: row.surname, email: row.email, role: row.role, passwordHash, mustChangePassword: passwordHash !== null, profile: { create: {} } },
    select: { id: true, name: true, email: true, passwordHash: true },
  });
}

/** CSV bulk import. New accounts have no password; each gets a one-time "set your password" invitation. */
export async function importUsersAction(csvText: unknown): Promise<ActionResult<ImportUsersResult>> {
  const admin = await requireRole("ADMIN");
  if (typeof csvText !== "string" || csvText.length > 1_000_000) return fail("CSV dosyası okunamadı (en fazla 1 MB).");

  const { rows, errors, missingColumns } = parseUserCsv(csvText);
  if (missingColumns.length > 0) return fail(`CSV başlığında eksik sütun: ${missingColumns.join(", ")}.`);
  if (rows.length === 0) return fail(errors[0] ? `Geçerli satır yok. Satır ${errors[0].line}: ${errors[0].message}` : "CSV dosyasında kullanıcı bulunamadı.");

  const existing = await db.user.findMany({ where: { email: { in: rows.map((r) => r.email), mode: "insensitive" } }, select: { email: true } });
  const taken = new Set(existing.map((u) => u.email.toLowerCase())); // row e-mails are already lowercased by the schema
  const fresh = rows.filter((r) => !taken.has(r.email));

  // Chunked, row-isolated writes: a row that fails (e.g. the e-mail was registered meanwhile) is reported
  // with its line number while the rest of its chunk still goes through.
  const created: Array<{ id: string; name: string; email: string; passwordHash: string | null }> = [];
  const rowErrors = [...errors];
  for (let i = 0; i < fresh.length; i += IMPORT_CHUNK_SIZE) {
    const chunk = fresh.slice(i, i + IMPORT_CHUNK_SIZE);
    const results = await Promise.allSettled(chunk.map(createImportedUser));
    results.forEach((result, index) => {
      if (result.status === "fulfilled") created.push(result.value);
      else {
        const unique = result.reason instanceof Prisma.PrismaClientKnownRequestError && result.reason.code === "P2002";
        rowErrors.push({ line: chunk[index]!.line, message: unique ? "Bu e-posta ile kayıtlı bir kullanıcı var" : "Kayıt oluşturulamadı" });
        if (!unique) console.error("[import] row failed", { line: chunk[index]!.line, error: result.reason instanceof Error ? result.reason.message : result.reason });
      }
    });
  }
  rowErrors.sort((a, b) => a.line - b.line);
  await enrollInProgram(created.map((u) => u.id)); // only participants are enrolled

  const delivering = emailDeliveryConfigured();
  const inviteLinks: ImportUsersResult["inviteLinks"] = [];
  for (const user of created.filter((u) => !u.passwordHash)) {
    const link = await createInviteLink(user);
    if (delivering) after(() => sendAccountInviteEmail(user, link).catch((e: unknown) => console.error("Invite e-mail failed", e)));
    else inviteLinks.push({ email: user.email, link });
  }

  await recordAudit({
    action: "user.imported",
    actorId: admin.id,
    metadata: { created: created.length, skippedExisting: taken.size, invalidRows: rowErrors.length },
  });
  revalidatePath("/admin/users");
  return ok({
    created: created.length,
    skippedExisting: [...taken],
    errors: rowErrors,
    inviteLinks,
    withPassword: created.filter((u) => u.passwordHash).length,
  });
}
