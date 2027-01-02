import { describe, expect, it } from "vitest";
import { dayKey } from "@/lib/format";
import { firstOpenDay } from "./availability";

const tenOClock = (day: Date) => new Date(`${dayKey(day)}T10:00:00+03:00`);
const openDay = (now: string) => dayKey(firstOpenDay(new Date(now), tenOClock));

describe("firstOpenDay", () => {
  it("is today until the default start hour, then tomorrow", () => {
    expect(openDay("2027-01-02T09:59:00+03:00")).toBe("2027-01-02");
    expect(openDay("2027-01-02T10:00:00+03:00")).toBe("2027-01-03");
    expect(openDay("2027-01-02T23:30:00+03:00")).toBe("2027-01-03");
  });

  it("uses the Istanbul day, not the UTC one", () => {
    expect(openDay("2027-01-02T00:30:00+03:00")).toBe("2027-01-02");
    expect(openDay("2027-01-31T22:30:00+03:00")).toBe("2027-02-01");
  });
});
