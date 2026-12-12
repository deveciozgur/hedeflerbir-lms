import { canApprove, canCancel, canComplete, type AppointmentStatus } from "./appointment-policy";
import type { Role } from "@/modules/identity/domain/role";

/**
 * The mentoring session state machine as one pure function. Sessions are created PENDING by an admin
 * (`scheduleSessionAction`, `bookForTeamAction`); every later change goes through `appointmentTransition()`:
 *
 * | event          | from               | actor                                      | to        |
 * | -------------- | ------------------ | ------------------------------------------ | --------- |
 * | approve        | PENDING, future    | ADMIN (mentor still an active MENTOR)      | CONFIRMED |
 * | cancel         | PENDING            | ADMIN                                      | CANCELLED |
 * | cancel         | CONFIRMED, ≥ 2 h   | ADMIN, its MENTOR, its contact STUDENT     | CANCELLED |
 * | complete       | CONFIRMED, started | ADMIN, its MENTOR                          | COMPLETED |
 * | setMeetingLink | PENDING            | ADMIN                                      | (same)    |
 * | setMeetingLink | CONFIRMED          | ADMIN, its MENTOR                          | (same)    |
 *
 * Mentors and team members never see a PENDING session, so for them it doesn't exist ("bulunamadı") rather than
 * being refused. The actions keep enforcing the same ownership in their Prisma `where`; this function is the rule
 * they share, and the conditional `updateMany` claim on the status read is still what makes a change stick.
 */

export type AppointmentEvent =
  /** "Onayla". `mentorActive`: the session's mentor is still an active MENTOR. */
  | { type: "approve"; mentorActive: boolean }
  /** `slotAdHoc`: the slot was created by an admin for this one session (`MentorSlot.adHoc`). */
  | { type: "cancel"; slotAdHoc: boolean }
  | { type: "complete" }
  | { type: "setMeetingLink"; link: string | null; currentLink: string | null };

export type AppointmentEventType = AppointmentEvent["type"];

export interface AppointmentActor {
  role: Role;
  /** The actor is the session's mentor (`Appointment.mentorId`). */
  isMentor: boolean;
  /** The actor is the session's contact, the team representative (`Appointment.studentId`). */
  isContact: boolean;
}

/** Who hears about a transition (in-app notification). `team` = the team's active members, else the contact. */
export interface Audience {
  mentor: boolean;
  team: boolean;
  /** The actor is left out (they know already). */
  exceptActor: boolean;
}

export const NOBODY: Audience = { mentor: false, team: false, exceptActor: false };

export type TransitionRefusal = "not_found" | "mentor_inactive" | "invalid_state";

export type AppointmentTransition =
  | {
      allowed: true;
      from: AppointmentStatus;
      to: AppointmentStatus;
      /** Nothing to write (the same meeting link again). */
      unchanged: boolean;
      notify: Audience;
      /** E-mail sent after the commit. */
      email: "booked" | "cancelled" | null;
      /** cancel only: the slot's `isBooked` afterwards (true keeps it closed, false reopens it). */
      slotBooked: boolean | null;
      /** complete only: record `AppointmentAttendee` rows and re-sync the mentoring badges. */
      recordAttendees: boolean;
    }
  | { allowed: false; code: TransitionRefusal; reason: string };

const NOT_FOUND = { session: "Seans bulunamadı.", appointment: "Randevu bulunamadı." } as const;

const refuse = (code: TransitionRefusal, reason: string): AppointmentTransition => ({ allowed: false, code, reason });

const allow = (
  from: AppointmentStatus,
  to: AppointmentStatus,
  extra: Partial<Omit<Extract<AppointmentTransition, { allowed: true }>, "allowed" | "from" | "to">> = {},
): AppointmentTransition => ({
  allowed: true,
  from,
  to,
  unchanged: false,
  notify: NOBODY,
  email: null,
  slotBooked: null,
  recordAttendees: false,
  ...extra,
});

export function appointmentTransition(
  appointment: { status: AppointmentStatus; startTime: Date },
  event: AppointmentEvent,
  actor: AppointmentActor,
  now: Date = new Date(),
): AppointmentTransition {
  const { status } = appointment;
  const isAdmin = actor.role === "ADMIN";
  const ownMentor = actor.role === "MENTOR" && actor.isMentor;

  switch (event.type) {
    case "approve": {
      if (!isAdmin) return refuse("not_found", NOT_FOUND.session);
      // The mentor may have been suspended or given another role since the session was scheduled.
      if (!event.mentorActive) {
        return refuse("mentor_inactive", "Bu seansın mentoru artık aktif bir mentor değil. Seansı iptal edip başka bir mentorla planlayın.");
      }
      const eligibility = canApprove(appointment, now);
      if (!eligibility.allowed) return refuse("invalid_state", eligibility.reason);
      // From now on the mentor and every team member see it.
      return allow(status, "CONFIRMED", { notify: { mentor: true, team: true, exceptActor: false }, email: "booked" });
    }

    case "cancel": {
      // Mentors and representatives only ever see approved sessions, so they may only cancel those; a PENDING one is
      // the admin's to withdraw (otherwise a guessed id would cancel a session they can't see).
      const visible = isAdmin || ((ownMentor || (actor.role === "STUDENT" && actor.isContact)) && status !== "PENDING");
      if (!visible) return refuse("not_found", NOT_FOUND.appointment);
      const eligibility = canCancel(appointment, now);
      if (!eligibility.allowed) return refuse("invalid_state", eligibility.reason);
      // Only an approved session was ever announced; a PENDING one is withdrawn silently. Everyone who was told
      // hears about the cancellation, except whoever cancelled it.
      const announced = status !== "PENDING";
      return allow(status, "CANCELLED", {
        notify: announced ? { mentor: true, team: true, exceptActor: true } : NOBODY,
        email: announced ? "cancelled" : null,
        // A student/admin cancellation re-opens a slot the mentor published; a mentor cancellation withdraws it, and
        // an admin's ad-hoc slot was never availability, so it stays closed.
        slotBooked: actor.role === "MENTOR" || event.slotAdHoc,
      });
    }

    case "complete": {
      if (!isAdmin && !ownMentor) return refuse("not_found", NOT_FOUND.appointment);
      const eligibility = canComplete(appointment, now);
      if (!eligibility.allowed) return refuse("invalid_state", eligibility.reason);
      return allow(status, "COMPLETED", { recordAttendees: true });
    }

    case "setMeetingLink": {
      // Admins set it on open sessions; a mentor only on their own approved ones (they never see PENDING).
      const editable = isAdmin ? status === "PENDING" || status === "CONFIRMED" : ownMentor && status === "CONFIRMED";
      if (!editable) return refuse("not_found", NOT_FOUND.session);
      if (event.currentLink === event.link) return allow(status, status, { unchanged: true });
      // Teams only see approved sessions, so a PENDING one stays silent until "Onayla"; clearing the link is silent too.
      const announce = status === "CONFIRMED" && Boolean(event.link);
      return allow(status, status, { notify: announce ? { mentor: false, team: true, exceptActor: false } : NOBODY });
    }
  }
}

/**
 * The user ids an audience resolves to, in a stable order (mentor first), without duplicates. A session with a team
 * reaches its active members; one without a team (`teamMemberIds` null) reaches its contact.
 */
export function audienceIds(
  audience: Audience,
  parties: { mentorId: string; contactId: string; teamMemberIds: readonly string[] | null; actorId: string },
): string[] {
  const ids = new Set<string>();
  if (audience.mentor) ids.add(parties.mentorId);
  if (audience.team) for (const id of parties.teamMemberIds ?? [parties.contactId]) ids.add(id);
  if (audience.exceptActor) ids.delete(parties.actorId);
  return [...ids];
}
