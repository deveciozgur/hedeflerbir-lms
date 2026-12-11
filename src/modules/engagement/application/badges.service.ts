import "server-only";
import { db, lockKeys } from "@/server/db";
import { chunk } from "@/lib/chunk";
import { attendanceTally } from "@/modules/learning/domain/attendance";
import { BADGES, badgeProgress, planBadgeSync, type BadgeIcon, type StudentStats } from "../domain/badges";

/** Badges and rates count live trainings only: the self-paced demo course is DRAFT, as everywhere else. */
const programmeSession = { course: { status: { not: "DRAFT" } } } as const;

export async function computeStudentStats(studentId: string): Promise<StudentStats> {
  const [attendances, mentorSessions] = await Promise.all([
    db.sessionAttendance.findMany({ where: { studentId, session: programmeSession }, select: { status: true, session: { select: { badgeCode: true } } } }),
    // Sessions recorded for this student when they were completed (the team at that time), not the current team's.
    db.appointmentAttendee.count({ where: { userId: studentId, appointment: { status: "COMPLETED" } } }),
  ]);

  return {
    attendedBadgeCodes: attendances.flatMap((a) => (a.status === "PRESENT" && a.session.badgeCode ? [a.session.badgeCode] : [])),
    completedMentorSessions: mentorSessions,
    attendance: attendanceTally(attendances.map((a) => a.status)),
  };
}

export interface BadgeView {
  code: string;
  name: string;
  description: string;
  icon: BadgeIcon;
  awardedAt: Date | null;
  progress: number;
}

/** All programme badges in catalog order, earned (with date) or locked (with progress). */
export async function getBadgeShowcase(studentId: string): Promise<{ badges: BadgeView[]; stats: StudentStats }> {
  const [awarded, stats] = await Promise.all([
    db.userBadge.findMany({ where: { userId: studentId }, select: { awardedAt: true, badge: { select: { code: true } } } }),
    computeStudentStats(studentId),
  ]);
  const awardedAt = new Map(awarded.map((b) => [b.badge.code, b.awardedAt]));
  return {
    stats,
    badges: BADGES.map((b) => ({
      code: b.code,
      name: b.name,
      description: b.description,
      icon: b.icon,
      awardedAt: awardedAt.get(b.code) ?? null,
      progress: awardedAt.has(b.code) ? 1 : badgeProgress(b, stats),
    })),
  };
}

/** Grants (or, for admins correcting a mistake, revokes) one badge by hand. */
export async function setBadge(studentId: string, code: string, awarded: boolean): Promise<void> {
  const badge = BADGES.find((b) => b.code === code);
  if (!badge) throw new Error(`Unknown badge ${code}`);
  const row = await db.badge.upsert({
    where: { code },
    create: { code, name: badge.name, description: badge.description, icon: badge.icon },
    update: { name: badge.name, description: badge.description, icon: badge.icon },
    select: { id: true },
  });
  if (!awarded) {
    await db.userBadge.deleteMany({ where: { userId: studentId, badgeId: row.id } });
    return;
  }
  // Insert-if-absent: a double click or two concurrent toggles must not hit the (userId, badgeId) key.
  // An admin's award is `manual`, so a later rule sync keeps it; one the participant already earned becomes manual too.
  await db.$transaction(async (tx) => {
    const { count } = await tx.userBadge.createMany({ data: [{ userId: studentId, badgeId: row.id, manual: true }], skipDuplicates: true });
    if (count === 0) {
      await tx.userBadge.updateMany({ where: { userId: studentId, badgeId: row.id }, data: { manual: true } });
      return;
    }
    await tx.notification.create({ data: { userId: studentId, type: "SYSTEM", title: `Yeni rozet: ${badge.name}`, body: badge.description, href: "/profile" } });
  });
}

/** Participants per sync transaction: bounded queries and bind parameters, short locks. */
const SYNC_CHUNK = 500;
/** One lock for every rule sync: two syncs for the same participant must not both grant (and notify) a badge. */
const BADGE_SYNC_LOCK = "badges:sync";

/**
 * Syncs participants' badges with the rules: grants anything newly earned (with a notification) and takes back
 * rule-earned badges whose data was corrected (a roll call changed to ABSENT). Admin-given (manual) badges stay.
 * Idempotent; call it after the triggering mutation, typically inside `after()`. Works in chunks of 500 with a
 * fixed number of bulk queries per chunk (not ~5 per participant), all reads and writes under one advisory lock.
 * Returns the granted codes per participant of the chunk.
 */
async function syncBadgeChunk(ids: string[]): Promise<Map<string, string[]>> {
  return db.$transaction(
    async (tx) => {
      await lockKeys(tx, BADGE_SYNC_LOCK);
      const students = (await tx.user.findMany({ where: { id: { in: ids }, role: "STUDENT" }, select: { id: true } })).map((u) => u.id);
      if (students.length === 0) return new Map<string, string[]>();

      const [present, mentoring, held] = await Promise.all([
        tx.sessionAttendance.findMany({
          where: { studentId: { in: students }, status: "PRESENT", session: { badgeCode: { not: null }, ...programmeSession } },
          select: { studentId: true, session: { select: { badgeCode: true } } },
        }),
        // Sessions recorded for the participant when they were completed (the team at that time), not the current team's.
        tx.appointmentAttendee.groupBy({ by: ["userId"], where: { userId: { in: students }, appointment: { status: "COMPLETED" } }, _count: true }),
        tx.userBadge.findMany({ where: { userId: { in: students } }, select: { userId: true, manual: true, badgeId: true, badge: { select: { code: true } } } }),
      ]);

      const plan = planBadgeSync(
        students.map((studentId) => ({
          studentId,
          attendedBadgeCodes: present.flatMap((a) => (a.studentId === studentId && a.session.badgeCode ? [a.session.badgeCode] : [])),
          completedMentorSessions: mentoring.find((m) => m.userId === studentId)?._count ?? 0,
          held: held.filter((h) => h.userId === studentId).map((h) => ({ code: h.badge.code, manual: h.manual })),
        })),
      );
      if (plan.grants.length === 0 && plan.revokes.length === 0) return new Map<string, string[]>();

      if (plan.revokes.length > 0) {
        const badgeIdByCode = new Map(held.map((h) => [h.badge.code, h.badgeId]));
        const byBadge = new Map<string, string[]>();
        for (const { studentId, code } of plan.revokes) {
          const badgeId = badgeIdByCode.get(code);
          if (badgeId) byBadge.set(badgeId, [...(byBadge.get(badgeId) ?? []), studentId]);
        }
        await tx.userBadge.deleteMany({
          where: { manual: false, OR: [...byBadge].map(([badgeId, userIds]) => ({ badgeId, userId: { in: userIds } })) },
        });
      }

      if (plan.grants.length > 0) {
        // Badge rows exist only for the foreign key: keep them in step with the catalog (at most 9 upserts).
        const badgeIds = new Map<string, string>();
        for (const code of new Set(plan.grants.map((g) => g.code))) {
          const badge = BADGES.find((b) => b.code === code);
          if (!badge) continue;
          const row = await tx.badge.upsert({
            where: { code },
            create: { code, name: badge.name, description: badge.description, icon: badge.icon },
            update: { name: badge.name, description: badge.description, icon: badge.icon },
            select: { id: true },
          });
          badgeIds.set(code, row.id);
        }
        const grants = plan.grants.filter((g) => badgeIds.has(g.code));
        await tx.userBadge.createMany({ data: grants.map((g) => ({ userId: g.studentId, badgeId: badgeIds.get(g.code)! })), skipDuplicates: true });
        await tx.notification.createMany({
          data: grants.map((g) => {
            const badge = BADGES.find((b) => b.code === g.code)!;
            return { userId: g.studentId, type: "SYSTEM" as const, title: `Yeni rozet: ${badge.name}`, body: badge.description, href: "/profile" };
          }),
        });
      }

      const granted = new Map<string, string[]>();
      for (const { studentId, code } of plan.grants) granted.set(studentId, [...(granted.get(studentId) ?? []), code]);
      return granted;
    },
    { timeout: 60_000, maxWait: 30_000 },
  );
}

/** Fire-and-forget wrapper for `after()` callbacks: badge failures never reach the user; one failed chunk doesn't stop the rest. */
export async function awardBadgesSafely(studentIds: readonly string[]): Promise<void> {
  for (const ids of chunk([...new Set(studentIds)], SYNC_CHUNK)) {
    await syncBadgeChunk(ids).catch((error: unknown) => console.error(`Badge sync failed for ${ids.length} participant(s)`, error));
  }
}
