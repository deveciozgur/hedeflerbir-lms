import { describe, expect, it } from "vitest";
import { PROGRAM_SLUG, ownedCourseWhere, ownsCourse } from "./program";

describe("course ownership", () => {
  it("grants the owner rights over an ordinary course", () => {
    expect(ownsCourse({ instructorId: "a", slug: "nextjs" }, "a")).toBe(true);
    expect(ownsCourse({ instructorId: "a", slug: "nextjs" }, "b")).toBe(false);
  });

  it("never treats the programme course as owned", () => {
    expect(ownsCourse({ instructorId: "a", slug: PROGRAM_SLUG }, "a")).toBe(false);
  });

  it("builds a where clause that excludes the programme", () => {
    expect(ownedCourseWhere("a")).toEqual({ instructorId: "a", slug: { not: PROGRAM_SLUG } });
  });
});
