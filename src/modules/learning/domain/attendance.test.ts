import { describe, expect, it } from "vitest";
import { attendanceRate, attendanceTally, rollCallChanges, tallyRate } from "./attendance";

describe("rollCallChanges", () => {
  it("sends everyone on the first roll call", () => {
    const next = [{ studentId: "a", status: "PRESENT" as const }, { studentId: "b", status: "ABSENT" as const }];
    expect(rollCallChanges([], next)).toEqual(next);
  });

  it("sends only new and changed rows on an edit", () => {
    const saved = [{ studentId: "a", status: "PRESENT" as const }, { studentId: "b", status: "PRESENT" as const }];
    const next = [
      { studentId: "a", status: "PRESENT" as const },
      { studentId: "b", status: "ABSENT" as const },
      { studentId: "c", status: "PRESENT" as const },
    ];
    expect(rollCallChanges(saved, next)).toEqual([{ studentId: "b", status: "ABSENT" }, { studentId: "c", status: "PRESENT" }]);
  });

  it("keeps the last status for a student listed twice", () => {
    expect(rollCallChanges([], [{ studentId: "a", status: "PRESENT" }, { studentId: "a", status: "EXCUSED" }])).toEqual([{ studentId: "a", status: "EXCUSED" }]);
  });

  it("returns nothing when nothing changed", () => {
    const rows = [{ studentId: "a", status: "ABSENT" as const }];
    expect(rollCallChanges(rows, rows)).toEqual([]);
  });

  it("handles a cohort far above the old 1,000-row cap", () => {
    const next = Array.from({ length: 5000 }, (_, i) => ({ studentId: `s${i}`, status: "PRESENT" as const }));
    expect(rollCallChanges([], next)).toHaveLength(5000);
  });
});

describe("attendanceRate", () => {
  it("leaves excused absences out", () => {
    expect(attendanceRate(["PRESENT", "ABSENT", "EXCUSED"])).toBe(50);
    expect(attendanceRate(["EXCUSED"])).toBeNull();
    expect(attendanceTally(["PRESENT", "ABSENT", "EXCUSED", "PRESENT"])).toEqual({ present: 2, counted: 3 });
    expect(tallyRate({ present: 2, counted: 3 })).toBe(67);
  });
});
