import { describe, expect, it } from "vitest";
import { average, percentage } from "./stats";

describe("percentage", () => {
  it("rounds the share and has no value without a whole", () => {
    expect(percentage(2, 3)).toBe(67);
    expect(percentage(0, 0)).toBeNull();
  });
});

describe("average", () => {
  it("rounds the mean and has no value for an empty list", () => {
    expect(average([50, 75, 100])).toBe(75);
    expect(average([66.6, 66.7])).toBe(67);
    expect(average([])).toBeNull();
  });
});
