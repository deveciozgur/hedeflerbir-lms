import "server-only";
import { db } from "@/server/db";
import { announcedAppointmentWhere } from "./appointment-scope";
import type { AppointmentStatus } from "../domain/appointment-policy";

const SCHEDULE_HORIZON_DAYS = 60;
const ISTANBUL_OFFSET_MS = 3 * 3_600_000;

export interface MentorSlotRow {
  id: string;
  startTime: Date;
  endTime: Date;
  isBooked: boolean;
  bookedBy: string | null;
}

export async function getMentorSchedule(mentorId: string): Promise<MentorSlotRow[]> {
  const now = new Date();
  const slots = await db.mentorSlot.findMany({
    where: { mentorId, endTime: { gt: now }, startTime: { lte: new Date(now.getTime() + SCHEDULE_HORIZON_DAYS * 86_400_000) } },
    orderBy: { startTime: "asc" },
    select: {
      id: true,
      startTime: true,
      endTime: true,
      isBooked: true,
      appointments: {
        where: { status: "CONFIRMED" },
        take: 1,
        select: { student: { select: { name: true, surname: true } } },
      },
    },
  });

  return slots.map(({ appointments, ...slot }) => {
    const student = appointments[0]?.student;
    return { ...slot, bookedBy: student ? `${student.name} ${student.surname}` : null };
  });
}

export interface TeamMemberBrief {
  id: string;
  name: string;
  surname: string;
  avatarUrl: string | null;
  department: string | null;
}

/** The requesting team as the mentor sees it before a session (or the contact alone for a legacy 1:1 booking). */
export interface TeamBrief {
  name: string | null;
  focusArea: string | null;
  /** Ekip temsilcisi: the member who coordinates sessions with the mentor. */
  representative: { name: string; surname: string } | null;
  contactEmail: string;
  members: TeamMemberBrief[];
}

export interface MentorAppointmentRow {
  id: string;
  status: AppointmentStatus;
  startTime: Date;
  endTime: Date;
  notes: string | null;
  /** Admin-only; mentor views leave it out. */
  adminNotes: string | null;
  /** External meeting link; the mentor (own sessions) and admins can view and set it. */
  meetingLink: string | null;
  mentorName: string;
  team: TeamBrief;
}

/** "pending" = defined by an admin, awaiting "Onayla" (admin only). Mentor and team views never include it. */
export type AppointmentPhase = "pending" | "upcoming" | "past";

const memberSelect = { id: true, name: true, surname: true, avatarUrl: true, profile: { select: { department: true } } } as const;

/** Appointments with the requesting team's brief: members, departments and focus area. */
export const getMentorAppointments = (mentorId: string, phase: AppointmentPhase) => listAppointments(phase, mentorId);

/** All mentors' sessions (admin) or one mentor's. */
export async function listAppointments(phase: AppointmentPhase, mentorId?: string): Promise<MentorAppointmentRow[]> {
  const now = new Date();
  const byMentor = mentorId ? { mentorId } : {};
  const rows = await db.appointment.findMany({
    where:
      phase === "pending"
        ? { ...byMentor, status: "PENDING" }
        : phase === "upcoming"
          ? { ...byMentor, status: "CONFIRMED", slot: { endTime: { gt: now } } }
          : // Same rule as the KPIs and reports: a session withdrawn before approval was never the mentor's to see.
            { ...byMentor, AND: [announcedAppointmentWhere, { OR: [{ status: { not: "CONFIRMED" } }, { slot: { endTime: { lte: now } } }] }] },
    orderBy: { slot: { startTime: phase === "past" ? "desc" : "asc" } },
    take: phase === "past" ? 50 : undefined,
    select: {
      id: true,
      status: true,
      notes: true,
      adminNotes: true,
      meetingLink: true,
      slot: { select: { startTime: true, endTime: true } },
      mentor: { select: { name: true, surname: true } },
      student: { select: { email: true, ...memberSelect } },
      team: {
        select: {
          name: true,
          focusArea: true,
          representative: { select: { name: true, surname: true } },
          members: { where: { isActive: true }, orderBy: { name: "asc" }, select: memberSelect },
        },
      },
    },
  });

  const toMember = ({ profile, ...m }: { id: string; name: string; surname: string; avatarUrl: string | null; profile: { department: string | null } | null }) => ({
    ...m,
    department: profile?.department ?? null,
  });

  return rows.map(({ slot, student, team, mentor, adminNotes, meetingLink, ...appointment }) => ({
    ...appointment,
    adminNotes: mentorId ? null : adminNotes,
    meetingLink,
    mentorName: `${mentor.name} ${mentor.surname}`,
    startTime: slot.startTime,
    endTime: slot.endTime,
    team: {
      name: team?.name ?? null,
      focusArea: team?.focusArea ?? null,
      representative: team?.representative ?? null,
      contactEmail: student.email,
      members: team ? team.members.map(toMember) : [toMember(student)],
    },
  }));
}

export interface MentorOverview {
  upcomingCount: number;
  openSlotCount: number;
  completedThisMonth: number;
  completedTotal: number;
  next: MentorAppointmentRow[];
}

export async function getMentorOverview(mentorId: string): Promise<MentorOverview> {
  const now = new Date();
  // First day of the current month in Istanbul (fixed UTC+3), not in the server's time zone.
  const local = new Date(now.getTime() + ISTANBUL_OFFSET_MS);
  const monthStart = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - ISTANBUL_OFFSET_MS);
  const [upcoming, openSlotCount, completedThisMonth, completedTotal] = await Promise.all([
    getMentorAppointments(mentorId, "upcoming"),
    db.mentorSlot.count({ where: { mentorId, isBooked: false, startTime: { gt: now } } }),
    db.appointment.count({ where: { mentorId, status: "COMPLETED", slot: { startTime: { gte: monthStart } } } }),
    db.appointment.count({ where: { mentorId, status: "COMPLETED" } }),
  ]);
  return { upcomingCount: upcoming.length, openSlotCount, completedThisMonth, completedTotal, next: upcoming.slice(0, 3) };
}
