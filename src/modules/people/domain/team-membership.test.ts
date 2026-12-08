import { describe, expect, it } from "vitest";
import { teamCleanupFor } from "./team-membership";

describe("teamCleanupFor", () => {
  it("keeps an active participant as they are", () => {
    expect(teamCleanupFor({ role: "STUDENT", isActive: true })).toEqual({ leaveTeam: false, dropRepresentative: false });
  });

  it("drops a suspended participant as representative but keeps the membership", () => {
    expect(teamCleanupFor({ role: "STUDENT", isActive: false })).toEqual({ leaveTeam: false, dropRepresentative: true });
  });

  it("removes anyone who is no longer a participant from the team", () => {
    for (const role of ["MENTOR", "INSTRUCTOR", "ADMIN"] as const) {
      expect(teamCleanupFor({ role, isActive: true })).toEqual({ leaveTeam: true, dropRepresentative: true });
    }
  });
});
