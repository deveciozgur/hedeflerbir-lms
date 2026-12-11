import { describe, expect, it } from "vitest";
import { attendanceRate, badgeChanges, BADGES, badgeByCode, badgeProgress, earnedBadgeCodes, planBadgeSync, TRAINING_BADGES, type StudentStats } from "./badges";

const stats = (overrides: Partial<StudentStats> = {}): StudentStats => ({
  attendedBadgeCodes: [],
  completedMentorSessions: 0,
  attendance: { present: 0, counted: 0 },
  ...overrides,
});

describe("badges", () => {
  it("defines 9 badges with unique codes: 6 training + 3 mentoring", () => {
    expect(BADGES).toHaveLength(9);
    expect(new Set(BADGES.map((b) => b.code)).size).toBe(9);
    expect(TRAINING_BADGES).toHaveLength(6);
  });

  it("earns training badges by attendance and mentoring badges by completed sessions", () => {
    const earned = earnedBadgeCodes(stats({ attendedBadgeCodes: ["girisimcilik"], completedMentorSessions: 2 }));
    expect(earned).toEqual(["girisimcilik", "mentorluk_seansi_1", "mentorluk_seansi_2"]);
  });

  it("fills mentoring progress per session, capped at 1", () => {
    const third = badgeByCode("mentorluk_seansi_3")!;
    expect(badgeProgress(third, stats({ completedMentorSessions: 1 }))).toBeCloseTo(1 / 3);
    expect(badgeProgress(third, stats({ completedMentorSessions: 5 }))).toBe(1);
    expect(badgeByCode("yok")).toBeNull();
  });

  it("computes the attendance rate, null before the first roll call", () => {
    expect(attendanceRate({ present: 0, counted: 0 })).toBeNull();
    expect(attendanceRate({ present: 2, counted: 3 })).toBe(67);
  });
});

describe("badgeChanges", () => {
  it("grants newly earned badges", () => {
    expect(badgeChanges([], ["girisimcilik"])).toEqual({ grant: ["girisimcilik"], revoke: [] });
  });

  it("takes back an automatic badge whose roll call was corrected", () => {
    expect(badgeChanges([{ code: "girisimcilik", manual: false }], [])).toEqual({ grant: [], revoke: ["girisimcilik"] });
  });

  it("keeps badges an admin gave by hand", () => {
    expect(badgeChanges([{ code: "girisimcilik", manual: true }], [])).toEqual({ grant: [], revoke: [] });
  });

  it("changes nothing when held matches earned", () => {
    expect(badgeChanges([{ code: "sosyal_inovasyon", manual: false }], ["sosyal_inovasyon"])).toEqual({ grant: [], revoke: [] });
  });
});

describe("planBadgeSync", () => {
  it("grants and revokes per participant with the same rules as badgeChanges", () => {
    const plan = planBadgeSync([
      { studentId: "a", attendedBadgeCodes: ["girisimcilik"], completedMentorSessions: 1, held: [] },
      { studentId: "b", attendedBadgeCodes: [], completedMentorSessions: 0, held: [{ code: "girisimcilik", manual: false }, { code: "sosyal_inovasyon", manual: true }] },
      { studentId: "c", attendedBadgeCodes: ["girisimcilik"], completedMentorSessions: 0, held: [{ code: "girisimcilik", manual: false }] },
    ]);
    expect(plan.grants).toEqual([
      { studentId: "a", code: "girisimcilik" },
      { studentId: "a", code: "mentorluk_seansi_1" },
    ]);
    // b's roll call was corrected to ABSENT: the rule-earned badge goes, the admin-given one stays.
    expect(plan.revokes).toEqual([{ studentId: "b", code: "girisimcilik" }]);
  });

  it("plans nothing when everyone is in sync", () => {
    expect(planBadgeSync([{ studentId: "a", attendedBadgeCodes: [], completedMentorSessions: 0, held: [] }])).toEqual({ grants: [], revokes: [] });
  });
});
