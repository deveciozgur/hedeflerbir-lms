"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db, lockKeys } from "@/server/db";
import { announcedAppointmentWhere } from "@/modules/mentoring/application/appointment-scope";
import { recordId } from "@/lib/ids";
import { requireRole } from "@/server/auth/guards";
import { recordAudit } from "@/server/audit";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { setBadge } from "@/modules/engagement/application/badges.service";
import { badgeByCode } from "@/modules/engagement/domain/badges";
import { listTeamCandidates, type TeamCandidate } from "./teams.queries";

const teamSchema = z.object({
  name: z.string().trim().min(2, { error: "Ekip adı en az 2 karakter olmalı." }).max(80),
  focusArea: z.string().trim().max(2000, { error: "En fazla 2000 karakter olabilir." }),
  memberIds: z.array(z.string().min(1)).min(1, { error: "En az bir üye seçin." }).max(50),
  representativeId: z.string().min(1, { error: "Ekip temsilcisini seçin." }),
});

const revalidatePeople = () => {
  revalidatePath("/admin", "layout");
  revalidatePath("/team");
  revalidatePath("/mentor", "layout");
};

/** Only a clash on Team.name is a duplicate name; Team.representativeId is unique too (a concurrent save). */
const duplicateName = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && JSON.stringify(error.meta?.target ?? "").includes("name");

class InvalidMembersError extends Error {}

export interface NewTeamOptions {
  teams: Array<{ id: string; name: string }>;
  candidates: TeamCandidate[];
}

/**
 * The create dialog's pickers ("Yeni ekip kur" on the admin home), loaded when the dialog opens so the home page
 * doesn't carry every participant on each view.
 */
export async function getNewTeamOptionsAction(): Promise<ActionResult<NewTeamOptions>> {
  await requireRole("ADMIN");
  const [teams, candidates] = await Promise.all([
    db.team.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    listTeamCandidates(),
  ]);
  return ok({ teams, candidates });
}

/**
 * Creates or updates a team with its members and representative (admin only; participants see it
 * read-only on "Ekibim"). Members join from any team; a representative who moves loses that role.
 */
export async function saveTeamAction(rawTeamId: unknown, input: unknown): Promise<ActionResult<{ id: string }>> {
  const admin = await requireRole("ADMIN");
  // null creates a team; anything else must be a valid id (a bound client argument is not type-checked at runtime).
  const teamId = rawTeamId === null ? null : recordId(rawTeamId);
  if (teamId === "") return fail("Ekip bulunamadı.");
  const parsed = teamSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);
  const { name, focusArea, representativeId } = parsed.data;
  const memberIds = [...new Set(parsed.data.memberIds)];
  if (!memberIds.includes(representativeId)) return fail("Temsilci ekip üyelerinden biri olmalı.", { representativeId: ["Üyelerden birini seçin."] });

  if (teamId && !(await db.team.findUnique({ where: { id: teamId }, select: { id: true } }))) return fail("Ekip bulunamadı.");

  try {
    const id = await db.$transaction(async (tx) => {
      // Checked under the lock role and suspension changes take: a member suspended or made an instructor
      // meanwhile can't end up on the team (or as its representative).
      await lockKeys(tx, "admins");
      const valid = await tx.user.count({ where: { id: { in: memberIds }, role: "STUDENT", isActive: true } });
      if (valid !== memberIds.length) throw new InvalidMembersError();
      // The representative column is unique: clear it before reassigning.
      const team = teamId
        ? await tx.team.update({ where: { id: teamId }, data: { name, focusArea: focusArea || null, representativeId: null }, select: { id: true } })
        : await tx.team.create({ data: { name, focusArea: focusArea || null }, select: { id: true } });
      await tx.user.updateMany({ where: { teamId: team.id, id: { notIn: memberIds } }, data: { teamId: null } });
      await tx.team.updateMany({ where: { id: { not: team.id }, representativeId: { in: memberIds } }, data: { representativeId: null } });
      await tx.user.updateMany({ where: { id: { in: memberIds } }, data: { teamId: team.id } });
      await tx.team.update({ where: { id: team.id }, data: { representativeId } });
      return team.id;
    });
    await recordAudit({
      action: "team.changed",
      actorId: admin.id,
      targetType: "team",
      targetId: id,
      metadata: { [teamId ? "updated" : "created"]: name, members: memberIds.length },
    });
    revalidatePeople();
    return ok({ id });
  } catch (error) {
    if (error instanceof InvalidMembersError) return fail("Seçilen üyelerden biri bulunamadı.");
    if (duplicateName(error)) return fail("Bu adla bir ekip zaten var.", { name: ["Başka bir ad seçin."] });
    throw error;
  }
}

/**
 * Members become team-less. Refused while the team has a pending session or any session that was ever approved
 * (confirmed, completed, cancelled after approval): the appointment would lose its team (teamId set to null),
 * so reports and exports could no longer say which team a held session was for, and an upcoming one would stay
 * booked with nobody to attend. Only a team whose sessions were all withdrawn before approval can go.
 */
export async function deleteTeamAction(teamId: unknown): Promise<ActionResult> {
  const admin = await requireRole("ADMIN");
  const team = await db.team.findUnique({
    where: { id: recordId(teamId) },
    select: {
      id: true,
      name: true,
      _count: { select: { appointments: { where: { status: { in: ["PENDING", "CONFIRMED"] } } } } },
    },
  });
  if (!team) return fail("Ekip bulunamadı.");
  if (team._count.appointments > 0) {
    return fail(`Bu ekibin ${team._count.appointments} bekleyen ya da onaylı mentorluk seansı var. Önce Mentorlar sayfasından seansları iptal edin ya da tamamlayın.`);
  }
  const history = await db.appointment.count({ where: { teamId: team.id, ...announcedAppointmentWhere } });
  if (history > 0) {
    return fail(`Bu ekibin ${history} geçmiş mentorluk seansı var; silinirse raporlarda hangi ekibe ait oldukları kaybolur. Ekibi silmek yerine üyelerini başka ekiplere taşıyabilirsiniz.`);
  }
  // Conditional delete: a session scheduled since the check keeps the team.
  const { count } = await db.team.deleteMany({ where: { id: team.id, appointments: { none: { OR: [{ status: "PENDING" }, announcedAppointmentWhere] } } } });
  if (count === 0) return fail("Bu ekibe az önce bir mentorluk seansı planlandı. Önce Mentorlar sayfasından seansı iptal edin ya da tamamlayın.");
  await recordAudit({ action: "team.changed", actorId: admin.id, targetType: "team", targetId: team.id, metadata: { deleted: team.name } });
  revalidatePeople();
  return ok(undefined);
}

/** Manual badge award / correction by an admin (the "karma" model's manual half). */
export async function setBadgeAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole("ADMIN");
  const parsed = z.object({ userId: z.string().min(1), code: z.string().min(1), awarded: z.boolean() }).safeParse(input);
  if (!parsed.success || !badgeByCode(parsed.data.code)) return fail("Geçersiz rozet.");
  const user = await db.user.findFirst({ where: { id: parsed.data.userId, role: "STUDENT", erasedAt: null }, select: { id: true } });
  if (!user) return fail("Katılımcı bulunamadı.");

  await setBadge(user.id, parsed.data.code, parsed.data.awarded);
  await recordAudit({
    action: parsed.data.awarded ? "badge.awarded" : "badge.revoked",
    actorId: admin.id,
    targetType: "user",
    targetId: user.id,
    metadata: { badge: parsed.data.code },
  });
  revalidatePath("/admin", "layout");
  revalidatePath("/profile");
  revalidatePath("/dashboard");
  return ok(undefined);
}
