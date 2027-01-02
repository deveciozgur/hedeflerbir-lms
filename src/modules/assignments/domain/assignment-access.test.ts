import { describe, expect, it } from "vitest";
import { PROGRAM_SLUG } from "@/modules/learning/domain/program";
import { assignableTrainingWhere, changesLockedFields, gradedByWhere, manageableAssignmentWhere, parseTarget, targetValue } from "./assignment-access";

describe("assignment access", () => {
  it("limits an instructor to their own trainings and leaves every training to an admin", () => {
    expect(assignableTrainingWhere({ id: "u1", role: "INSTRUCTOR" })).toEqual({ course: { status: { not: "DRAFT" } }, instructorId: "u1" });
    expect(assignableTrainingWhere({ id: "u1", role: "ADMIN" })).toEqual({ course: { status: { not: "DRAFT" } } });
  });

  it("never grants rights through the programme course's instructorId", () => {
    expect(gradedByWhere("u1").OR[0]).toEqual({ course: { instructorId: "u1", slug: { not: PROGRAM_SLUG } } });
    expect(manageableAssignmentWhere({ id: "u1", role: "INSTRUCTOR" })).toEqual(gradedByWhere("u1"));
  });
});

describe("assignment target", () => {
  it("round-trips a training and a course", () => {
    expect(parseTarget(targetValue({ kind: "training", id: "cabc1" }))).toEqual({ kind: "training", id: "cabc1" });
    expect(parseTarget("course:cabc1")).toEqual({ kind: "course", id: "cabc1" });
  });

  it.each(["", "cabc1", "training:", "lesson:cabc1", "training:a b"])("refuses %j", (value) => {
    expect(parseTarget(value)).toBeNull();
  });
});

describe("changesLockedFields", () => {
  const current = { maxScore: 100, acceptedFileTypes: ["pdf", "zip"] };
  it("ignores the order of file types", () => {
    expect(changesLockedFields(current, { maxScore: 100, acceptedFileTypes: ["zip", "pdf"] })).toBe(false);
  });
  it("notices a new max score or file type", () => {
    expect(changesLockedFields(current, { ...current, maxScore: 50 })).toBe(true);
    expect(changesLockedFields(current, { ...current, acceptedFileTypes: [] })).toBe(true);
  });
});
