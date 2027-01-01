import { describe, expect, it } from "vitest";
import { RETENTION_CATEGORIES, retentionDeadline, retentionStatus } from "./retention";

const END = new Date("2026-12-11T18:30:00.000Z");
const years = (key: string) => RETENTION_CATEGORIES.find((c) => c.key === key)?.years;

describe("retention periods", () => {
  it("are the ones decided on 1 Jan 2027", () => {
    expect(["account", "attendance", "assignments", "mentoring", "audit"].map(years)).toEqual([2, 2, 2, 2, 2]);
    expect(["messages", "notifications"].map(years)).toEqual([1, 1]);
    expect(years("certificates")).toBe(10);
  });
});

describe("retentionDeadline", () => {
  it("adds whole years to the programme end", () => {
    expect(retentionDeadline(END, 2).toISOString()).toBe("2028-12-11T18:30:00.000Z");
    expect(retentionDeadline(END, 10).toISOString()).toBe("2036-12-11T18:30:00.000Z");
  });

  it("falls back to 28 Feb when the end is a leap day", () => {
    expect(retentionDeadline(new Date("2028-02-29T10:00:00.000Z"), 1).toISOString()).toBe("2029-02-28T10:00:00.000Z");
  });
});

describe("retentionStatus", () => {
  const expired = (now: string) => retentionStatus(END, new Date(now)).filter((s) => s.expired).map((s) => s.key);

  it("expires nothing before the first deadline", () => {
    expect(expired("2027-12-11T18:30:00.000Z")).toEqual([]);
  });

  it("expires messages and notifications after one year, the rest after two, certificates after ten", () => {
    expect(expired("2027-12-12T00:00:00.000Z")).toEqual(["messages", "notifications"]);
    expect(expired("2028-12-12T00:00:00.000Z")).toEqual(["account", "attendance", "assignments", "mentoring", "messages", "notifications", "audit"]);
    expect(expired("2036-12-12T00:00:00.000Z")).toHaveLength(RETENTION_CATEGORIES.length);
  });

  it("has no deadline while the programme has no end", () => {
    const status = retentionStatus(null, new Date("2040-01-01T00:00:00.000Z"));
    expect(status.every((s) => s.deadline === null && !s.expired)).toBe(true);
  });
});
