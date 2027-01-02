import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { pageWindow, searchTerms, type ListQuery, type Paged } from "@/lib/list-query";
import type { Role } from "@/modules/identity/domain/role";
import type { PersonRecord, PersonSummary } from "../domain/person";

const personSelect = {
  id: true,
  name: true,
  surname: true,
  avatarUrl: true,
  role: true,
  profile: { select: { school: true, department: true, bio: true, title: true, expertiseArea: true } },
} satisfies Prisma.UserSelect;

type PersonRow = Prisma.UserGetPayload<{ select: typeof personSelect }>;

const toSummary = ({ profile, ...user }: PersonRow): PersonSummary => ({
  ...user,
  school: profile?.school ?? null,
  department: profile?.department ?? null,
  about: profile?.bio ?? null,
  title: profile?.title ?? null,
  expertiseArea: profile?.expertiseArea ?? null,
});

const byName = [{ name: "asc" as const }, { surname: "asc" as const }];
/** Same order with a tiebreaker, so a page boundary never repeats or skips someone with the same name. */
const byNameStable = [...byName, { id: "asc" as const }];

const contains = (term: string) => ({ contains: term, mode: "insensitive" as const });

/**
 * `?q=` on a people list, case-insensitive: every word matches the name, surname or school (and the e-mail where
 * the viewer may see it, i.e. the admin).
 */
const personSearchWhere = (q: string, { email }: { email: boolean }): Prisma.UserWhereInput => {
  const terms = searchTerms(q);
  if (terms.length === 0) return {};
  return {
    AND: terms.map((term) => ({
      OR: [
        { name: contains(term) },
        { surname: contains(term) },
        { profile: { is: { school: contains(term) } } },
        ...(email ? [{ email: contains(term) }] : []),
      ],
    })),
  };
};

/** One page of `where` (count first, so a page past the end shows the last page). */
async function pageOf<T>(where: Prisma.UserWhereInput, query: ListQuery, rows: (skip: number, take: number) => Promise<T[]>): Promise<Paged<T>> {
  const total = await db.user.count({ where });
  const { page, pageCount, skip, take } = pageWindow(total, query.page);
  return { items: total === 0 ? [] : await rows(skip, take), total, page, pageCount };
}

/** Active users of one role, e.g. all participants or mentors; `exceptId` leaves the viewer out. */
export async function listPeople(role: Role, exceptId?: string): Promise<PersonSummary[]> {
  const rows = await db.user.findMany({
    where: { role, isActive: true, ...(exceptId ? { id: { not: exceptId } } : {}) },
    orderBy: byName,
    select: personSelect,
  });
  return rows.map(toSummary);
}

/**
 * Active participants, one page at a time with `?q=` search (/participants, /instructor/students); `exceptId` leaves
 * the viewer out. Searches name, surname and school.
 */
export async function searchParticipants(query: ListQuery, exceptId?: string): Promise<Paged<PersonSummary>> {
  const where: Prisma.UserWhereInput = {
    role: "STUDENT",
    isActive: true,
    ...(exceptId ? { id: { not: exceptId } } : {}),
    ...personSearchWhere(query.q, { email: false }),
  };
  return pageOf(where, query, async (skip, take) =>
    (await db.user.findMany({ where, orderBy: byNameStable, skip, take, select: personSelect })).map(toSummary),
  );
}

export interface MyTeam {
  name: string;
  /** "Projede çözmek istediğiniz sorun" */
  focusArea: string | null;
  representative: PersonSummary | null;
  /** Every active member, the viewer included. */
  members: PersonSummary[];
}

/** The student's team ("Ekibim", read-only); null when the student has no team yet. */
export async function getMyTeam(studentId: string): Promise<MyTeam | null> {
  const me = await db.user.findUnique({ where: { id: studentId }, select: { teamId: true } });
  if (!me?.teamId) return null;
  const team = await db.team.findUnique({
    where: { id: me.teamId },
    select: {
      name: true,
      focusArea: true,
      representative: { select: personSelect },
      members: { where: { isActive: true }, orderBy: byName, select: personSelect },
    },
  });
  if (!team) return null;
  return {
    name: team.name,
    focusArea: team.focusArea,
    representative: team.representative ? toSummary(team.representative) : null,
    members: team.members.map(toSummary),
  };
}

export interface AdminParticipant extends PersonRecord {
  /** Badges currently held (UserBadge rows), for the manual award panel. */
  badgeCodes: string[];
}

/** /admin/participants: one page of active (or suspended) participants with `?q=` search (name, surname, e-mail, school). */
export async function listParticipantsForAdmin(query: ListQuery, { active }: { active: boolean }): Promise<Paged<AdminParticipant>> {
  const where: Prisma.UserWhereInput = { role: "STUDENT", isActive: active, erasedAt: null, ...personSearchWhere(query.q, { email: true }) };
  return pageOf(where, query, (skip, take) => adminParticipantPage(where, skip, take));
}

async function adminParticipantPage(where: Prisma.UserWhereInput, skip: number, take: number): Promise<AdminParticipant[]> {
  const rows = await db.user.findMany({
    where,
    orderBy: byNameStable,
    skip,
    take,
    select: {
      ...personSelect,
      email: true,
      profile: { select: { ...personSelect.profile.select, city: true, goals: true, socialLinks: true } },
      team: { select: { name: true, focusArea: true } },
      representedTeam: { select: { id: true } },
      badges: { select: { badge: { select: { code: true } } } },
      attendances: {
        where: { session: { course: { status: { not: "DRAFT" } } } },
        orderBy: { session: { scheduleDate: "desc" } },
        take: 12,
        select: { status: true, session: { select: { title: true, scheduleDate: true } } },
      },
    },
  });
  return rows.map(({ email, profile, team, representedTeam, badges, attendances, ...row }) => {
    const links = (profile?.socialLinks ?? {}) as Record<string, unknown>;
    return {
      ...toSummary({ ...row, profile }),
      email,
      city: profile?.city ?? null,
      goals: profile?.goals ?? null,
      socialLinks: Object.fromEntries(Object.entries(links).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== "")),
      team,
      isRepresentative: representedTeam !== null,
      attendance: attendances.map((a) => ({ title: a.session.title, date: a.session.scheduleDate, status: a.status })),
      badgeCodes: badges.map((b) => b.badge.code),
    };
  });
}
