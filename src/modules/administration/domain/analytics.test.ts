import { describe, expect, it } from "vitest";
import { average } from "@/lib/stats";
import { gradedShares } from "@/modules/assignments/domain/submission-status";
import { gradedShareCounts, scoreDistribution, weightedAverage, weightedScoreDistribution } from "./analytics";

describe("aggregated metrics match the row-by-row helpers", () => {
  const rows = [
    { grade: 45, maxScore: 50, count: 3 },
    { grade: 7, maxScore: 10, count: 2 },
    { grade: 1, maxScore: 3, count: 4 },
    { grade: 20, maxScore: 0, count: 5 },
    { grade: 0, maxScore: 100, count: 1 },
    { grade: 100, maxScore: 100, count: 2 },
  ];
  const expanded = rows.flatMap((r) => Array.from({ length: r.count }, () => ({ status: "GRADED", grade: r.grade, maxScore: r.maxScore })));
  const shares = gradedShares(expanded);

  it("weightedAverage equals average over the expanded list", () => {
    expect(weightedAverage(gradedShareCounts(rows))).toBe(average(shares));
    expect(weightedAverage([{ value: 50, count: 1 }, { value: 75, count: 3 }])).toBe(average([50, 75, 75, 75]));
  });

  it("weightedScoreDistribution equals scoreDistribution over the expanded list", () => {
    expect(weightedScoreDistribution(gradedShareCounts(rows))).toEqual(scoreDistribution(shares));
  });

  it("skips assignments without a maximum, like gradedShares", () => {
    expect(gradedShareCounts([{ grade: 5, maxScore: 0, count: 9 }])).toEqual([]);
  });

  it("is null and all-zero when empty", () => {
    expect(weightedAverage([])).toBeNull();
    expect(weightedScoreDistribution([]).every((b) => b.value === 0)).toBe(true);
  });
});
