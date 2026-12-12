import { describe, expect, it } from "vitest";
import type { Role } from "@/modules/identity/domain/role";
import type { AppointmentStatus } from "./appointment-policy";
import { appointmentTransition, audienceIds, NOBODY, type AppointmentActor, type AppointmentEvent } from "./appointment-transition";

const now = new Date("2026-12-12T12:00:00Z");
const inHours = (hours: number) => new Date(now.getTime() + hours * 3_600_000);
const FUTURE = inHours(24);
const PAST = inHours(-1);

const STATUSES: AppointmentStatus[] = ["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"];

const admin: AppointmentActor = { role: "ADMIN", isMentor: false, isContact: false };
const ownMentor: AppointmentActor = { role: "MENTOR", isMentor: true, isContact: false };
const otherMentor: AppointmentActor = { role: "MENTOR", isMentor: false, isContact: false };
const contact: AppointmentActor = { role: "STUDENT", isMentor: false, isContact: true };
const teamMember: AppointmentActor = { role: "STUDENT", isMentor: false, isContact: false };
const instructor: AppointmentActor = { role: "INSTRUCTOR", isMentor: false, isContact: false };

const approve: AppointmentEvent = { type: "approve", mentorActive: true };
const cancel: AppointmentEvent = { type: "cancel", slotAdHoc: false };
const complete: AppointmentEvent = { type: "complete" };
const link = (to: string | null, from: string | null = null): AppointmentEvent => ({ type: "setMeetingLink", link: to, currentLink: from });

const run = (status: AppointmentStatus, startTime: Date, event: AppointmentEvent, actor: AppointmentActor) =>
  appointmentTransition({ status, startTime }, event, actor, now);

describe("appointmentTransition: approve", () => {
  it("admin approves a future PENDING session; mentor and team are notified and e-mailed", () => {
    expect(run("PENDING", FUTURE, approve, admin)).toEqual({
      allowed: true,
      from: "PENDING",
      to: "CONFIRMED",
      unchanged: false,
      notify: { mentor: true, team: true, exceptActor: false },
      email: "booked",
      slotBooked: null,
      recordAttendees: false,
    });
  });

  it("refuses when the mentor is no longer an active mentor, before looking at the status", () => {
    expect(run("PENDING", FUTURE, { type: "approve", mentorActive: false }, admin)).toMatchObject({ allowed: false, code: "mentor_inactive" });
    expect(run("CANCELLED", FUTURE, { type: "approve", mentorActive: false }, admin)).toMatchObject({ allowed: false, code: "mentor_inactive" });
  });

  it("refuses a session whose start has passed", () => {
    expect(run("PENDING", PAST, approve, admin)).toEqual({ allowed: false, code: "invalid_state", reason: "Başlangıç saati geçmiş bir seans onaylanamaz." });
    expect(run("PENDING", now, approve, admin)).toMatchObject({ allowed: false, code: "invalid_state" });
  });

  it.each(["CONFIRMED", "CANCELLED", "COMPLETED"] as const)("refuses %s", (status) => {
    expect(run(status, FUTURE, approve, admin)).toEqual({ allowed: false, code: "invalid_state", reason: "Bu seans onay beklemiyor." });
  });

  it.each([ownMentor, otherMentor, contact, teamMember, instructor])("only an admin approves (%o)", (actor) => {
    expect(run("PENDING", FUTURE, approve, actor)).toMatchObject({ allowed: false, code: "not_found" });
  });
});

describe("appointmentTransition: cancel", () => {
  it("admin withdraws a PENDING session silently, even close to its start, and a published slot reopens", () => {
    for (const start of [FUTURE, inHours(1), PAST]) {
      expect(run("PENDING", start, cancel, admin)).toEqual({
        allowed: true,
        from: "PENDING",
        to: "CANCELLED",
        unchanged: false,
        notify: NOBODY,
        email: null,
        slotBooked: false,
        recordAttendees: false,
      });
    }
  });

  it.each([ownMentor, otherMentor, contact, teamMember, instructor])("a PENDING session is invisible to non-admins (%o)", (actor) => {
    expect(run("PENDING", FUTURE, cancel, actor)).toEqual({ allowed: false, code: "not_found", reason: "Randevu bulunamadı." });
  });

  it.each([
    ["admin", admin, false],
    ["its mentor", ownMentor, true],
    ["the contact", contact, false],
  ] as const)("%s cancels an approved session ≥ 2 h ahead; everyone else is told", (_label, actor, slotBooked) => {
    expect(run("CONFIRMED", FUTURE, cancel, actor)).toEqual({
      allowed: true,
      from: "CONFIRMED",
      to: "CANCELLED",
      unchanged: false,
      notify: { mentor: true, team: true, exceptActor: true },
      email: "cancelled",
      slotBooked,
      recordAttendees: false,
    });
  });

  it("an ad-hoc slot stays closed whoever cancels", () => {
    for (const actor of [admin, contact, ownMentor]) {
      expect(run("CONFIRMED", FUTURE, { type: "cancel", slotAdHoc: true }, actor)).toMatchObject({ allowed: true, slotBooked: true });
    }
    expect(run("PENDING", FUTURE, { type: "cancel", slotAdHoc: true }, admin)).toMatchObject({ allowed: true, slotBooked: true });
  });

  it.each([otherMentor, teamMember, instructor])("refuses someone who is neither admin, its mentor nor its contact (%o)", (actor) => {
    expect(run("CONFIRMED", FUTURE, cancel, actor)).toMatchObject({ allowed: false, code: "not_found" });
  });

  it("refuses an approved session less than 2 hours ahead, or already started", () => {
    for (const actor of [admin, ownMentor, contact]) {
      expect(run("CONFIRMED", inHours(1.99), cancel, actor)).toEqual({ allowed: false, code: "invalid_state", reason: "Seansa 2 saatten az kaldığı için iptal edilemez." });
      expect(run("CONFIRMED", PAST, cancel, actor)).toMatchObject({ allowed: false, code: "invalid_state" });
    }
    expect(run("CONFIRMED", inHours(2), cancel, admin)).toMatchObject({ allowed: true });
  });

  it.each(["CANCELLED", "COMPLETED"] as const)("refuses a %s session", (status) => {
    for (const actor of [admin, ownMentor, contact]) {
      expect(run(status, FUTURE, cancel, actor)).toEqual({ allowed: false, code: "invalid_state", reason: "Yalnızca onaylı randevular iptal edilebilir." });
    }
  });
});

describe("appointmentTransition: complete", () => {
  it.each([admin, ownMentor])("admin or its mentor completes a started approved session (%o)", (actor) => {
    expect(run("CONFIRMED", PAST, complete, actor)).toEqual({
      allowed: true,
      from: "CONFIRMED",
      to: "COMPLETED",
      unchanged: false,
      notify: NOBODY,
      email: null,
      slotBooked: null,
      recordAttendees: true,
    });
    expect(run("CONFIRMED", now, complete, actor)).toMatchObject({ allowed: true });
  });

  it("refuses a session that hasn't started", () => {
    expect(run("CONFIRMED", FUTURE, complete, admin)).toEqual({ allowed: false, code: "invalid_state", reason: "Seans başlamadan tamamlandı olarak işaretlenemez." });
  });

  it.each(["PENDING", "CANCELLED", "COMPLETED"] as const)("refuses a %s session", (status) => {
    expect(run(status, PAST, complete, admin)).toEqual({ allowed: false, code: "invalid_state", reason: "Randevu onaylı durumda değil." });
  });

  it.each([otherMentor, contact, teamMember, instructor])("refuses anyone else (%o)", (actor) => {
    expect(run("CONFIRMED", PAST, complete, actor)).toMatchObject({ allowed: false, code: "not_found" });
  });
});

describe("appointmentTransition: setMeetingLink", () => {
  it("admin sets the link of a PENDING session without telling anyone", () => {
    expect(run("PENDING", FUTURE, link("https://meet.example/a"), admin)).toMatchObject({ allowed: true, from: "PENDING", to: "PENDING", unchanged: false, notify: NOBODY });
  });

  it.each([admin, ownMentor])("a new link on an approved session goes to the team (%o)", (actor) => {
    expect(run("CONFIRMED", FUTURE, link("https://meet.example/a"), actor)).toMatchObject({
      allowed: true,
      to: "CONFIRMED",
      unchanged: false,
      notify: { mentor: false, team: true, exceptActor: false },
      email: null,
    });
    // The status is not time-bound: a started (not yet completed) session can still get its link.
    expect(run("CONFIRMED", PAST, link("https://meet.example/a"), actor)).toMatchObject({ allowed: true });
  });

  it("clearing the link is silent", () => {
    expect(run("CONFIRMED", FUTURE, link(null, "https://meet.example/a"), ownMentor)).toMatchObject({ allowed: true, unchanged: false, notify: NOBODY });
  });

  it("the same link again changes nothing", () => {
    expect(run("CONFIRMED", FUTURE, link("https://meet.example/a", "https://meet.example/a"), ownMentor)).toMatchObject({ allowed: true, unchanged: true, notify: NOBODY });
    expect(run("PENDING", FUTURE, link(null, null), admin)).toMatchObject({ allowed: true, unchanged: true });
  });

  it("a mentor can't see (or set) a PENDING session, nor someone else's", () => {
    expect(run("PENDING", FUTURE, link("https://meet.example/a"), ownMentor)).toEqual({ allowed: false, code: "not_found", reason: "Seans bulunamadı." });
    expect(run("CONFIRMED", FUTURE, link("https://meet.example/a"), otherMentor)).toMatchObject({ allowed: false, code: "not_found" });
  });

  it.each(["CANCELLED", "COMPLETED"] as const)("a %s session keeps its link", (status) => {
    for (const actor of [admin, ownMentor]) {
      expect(run(status, FUTURE, link("https://meet.example/a"), actor)).toMatchObject({ allowed: false, code: "not_found" });
    }
  });

  it.each([contact, teamMember, instructor])("participants and instructors can't set it (%o)", (actor) => {
    expect(run("CONFIRMED", FUTURE, link("https://meet.example/a"), actor)).toMatchObject({ allowed: false, code: "not_found" });
  });
});

describe("appointmentTransition: totality", () => {
  const events: AppointmentEvent[] = [approve, cancel, complete, link("https://meet.example/a")];
  const roles: Role[] = ["STUDENT", "INSTRUCTOR", "MENTOR", "ADMIN"];

  it("answers every status, event and actor, and only moves along the allowed edges", () => {
    const edges = new Set<string>();
    for (const status of STATUSES)
      for (const event of events)
        for (const role of roles)
          for (const isMentor of [false, true])
            for (const isContact of [false, true])
              for (const start of [FUTURE, PAST]) {
                const result = run(status, start, event, { role, isMentor, isContact });
                if (result.allowed) edges.add(`${result.from}>${event.type}>${result.to}`);
                else expect(result.reason).not.toBe("");
              }
    expect([...edges].sort()).toEqual([
      "CONFIRMED>cancel>CANCELLED",
      "CONFIRMED>complete>COMPLETED",
      "CONFIRMED>setMeetingLink>CONFIRMED",
      "PENDING>approve>CONFIRMED",
      "PENDING>cancel>CANCELLED",
      "PENDING>setMeetingLink>PENDING",
    ]);
  });
});

describe("audienceIds", () => {
  const parties = { mentorId: "m", contactId: "c", teamMemberIds: ["c", "a", "b"], actorId: "a" };

  it("mentor first, then the team's active members", () => {
    expect(audienceIds({ mentor: true, team: true, exceptActor: false }, parties)).toEqual(["m", "c", "a", "b"]);
  });

  it("leaves the actor out when asked", () => {
    expect(audienceIds({ mentor: true, team: true, exceptActor: true }, parties)).toEqual(["m", "c", "b"]);
    expect(audienceIds({ mentor: true, team: true, exceptActor: true }, { ...parties, actorId: "m" })).toEqual(["c", "a", "b"]);
  });

  it("falls back to the contact when the session has no team", () => {
    expect(audienceIds({ mentor: false, team: true, exceptActor: false }, { ...parties, teamMemberIds: null })).toEqual(["c"]);
  });

  it("an empty team reaches nobody on the team side", () => {
    expect(audienceIds({ mentor: false, team: true, exceptActor: false }, { ...parties, teamMemberIds: [] })).toEqual([]);
  });

  it("nobody is nobody", () => {
    expect(audienceIds(NOBODY, parties)).toEqual([]);
  });
});
