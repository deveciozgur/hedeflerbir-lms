import "server-only";
import { db } from "@/server/db";
import { BADGES, badgeChanges, badgeProgress, earnedBadgeCodes, type BadgeIcon, type StudentStats } from "../domain/badges";

export async function computeStudentStats(studentId: string): Promise<StudentStats> {
  const [attendances, mentorSessions] = await Promise.all([
    db.sessionAttendance.findMany({ where: { studentId }, select: { status: true, session: { select: { badgeCode: true } } } }),
    // Sessions recorded for this student when they were completed (the team at that time), not the current team's.
    db.appointmentAttendee.count({ where: { userId: studentId, appointment: { status: "COMPLETED" } } }),
  ]);

  const counted = attendances.filter((a) => a.status !== "EXCUSED");
  return {
    attendedBadgeCodes: attendances.flatMap((a) => (a.status === "PRESENT" && a.session.badgeCode ? [a.session.badgeCode] : [])),
    completedMentorSessions: mentorSessions,
    attendance: { present: counted.filter((a) => a.status === "PRESENT").length, counted: counted.length },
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

/**
 * Syncs one participant's badges with the rules: grants anything newly earned (with a notification) and takes
 * back rule-earned badges whose data was corrected (a roll call changed to ABSENT). Admin-given (manual) badges
 * stay. Idempotent; call it after the triggering mutation, typically inside `after()`. Returns the granted codes.
 */
export async function awardBadges(studentId: string): Promise<string[]> {
  const student = await db.user.findFirst({ where: { id: studentId, role: "STUDENT" }, select: { id: true } });
  if (!student) return [];

  const earned = earnedBadgeCodes(await computeStudentStats(studentId));
  const held = (await db.userBadge.findMany({ where: { userId: studentId }, select: { manual: true, badgeId: true, badge: { select: { code: true } } } })).map(
    (b) => ({ code: b.badge.code, manual: b.manual, badgeId: b.badgeId }),
  );
  const { grant, revoke } = badgeChanges(held, earned);
  const fresh = BADGES.filter((b) => grant.includes(b.code));
  if (fresh.length === 0 && revoke.length === 0) return [];

  await db.$transaction(async (tx) => {
    if (revoke.length > 0) {
      // Only rule-earned rows: an admin may have marked one manual in the meantime.
      await tx.userBadge.deleteMany({ where: { userId: studentId, manual: false, badgeId: { in: held.filter((h) => revoke.includes(h.code)).map((h) => h.badgeId) } } });
    }
    for (const badge of fresh) {
      const row = await tx.badge.upsert({
        where: { code: badge.code },
        create: { code: badge.code, name: badge.name, description: badge.description, icon: badge.icon },
        update: { name: badge.name, description: badge.description, icon: badge.icon },
        select: { id: true },
      });
      await tx.userBadge.upsert({
        where: { userId_badgeId: { userId: studentId, badgeId: row.id } },
        create: { userId: studentId, badgeId: row.id },
        update: {},
      });
    }
    if (fresh.length > 0) {
      await tx.notification.createMany({
        data: fresh.map((badge) => ({
          userId: studentId,
          type: "SYSTEM" as const,
          title: `Yeni rozet: ${badge.name}`,
          body: badge.description,
          href: "/profile",
        })),
      });
    }
  });

  return fresh.map((b) => b.code);
}

/** Fire-and-forget wrapper for `after()` callbacks — badge failures must never surface to the user. */
export async function awardBadgesSafely(studentIds: readonly string[]): Promise<void> {
  for (const id of studentIds) {
    await awardBadges(id).catch((error: unknown) => console.error("Badge evaluation failed", id, error));
  }
}
