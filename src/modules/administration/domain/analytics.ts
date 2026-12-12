import { percentage } from "@/lib/stats";

/** Pure metric calculations for the admin analytics panel. */

const DAY = 86_400_000;
const WEEK = 7 * DAY;

export interface WeekBucket {
  start: Date;
  end: Date;
}

/** The last `count` 7-day windows ending now, oldest first. */
export function trailingWeeks(now: Date, count: number): WeekBucket[] {
  return Array.from({ length: count }, (_, i) => {
    const end = new Date(now.getTime() - (count - 1 - i) * WEEK);
    return { start: new Date(end.getTime() - WEEK), end };
  });
}

/** Sum of a measure per bucket (e.g. watched seconds per week). */
export function sumPerWeek(points: ReadonlyArray<{ at: Date; value: number }>, buckets: readonly WeekBucket[]): number[] {
  return buckets.map((bucket) => points.reduce((sum, p) => (p.at > bucket.start && p.at <= bucket.end ? sum + p.value : sum), 0));
}

export const SCORE_BANDS = [
  { label: "0-49", min: 0, max: 49 },
  { label: "50-69", min: 50, max: 69 },
  { label: "70-84", min: 70, max: 84 },
  { label: "85-100", min: 85, max: 100 },
] as const;

/** Histogram of graded submissions by score percentage. */
export function scoreDistribution(percentages: readonly number[]): Array<{ label: string; value: number }> {
  return SCORE_BANDS.map((band) => ({
    label: band.label,
    value: percentages.filter((p) => Math.round(p) >= band.min && Math.round(p) <= band.max).length,
  }));
}

export interface MentoringTally {
  completed: number;
  cancelled: number;
  /** Confirmed sessions whose time has passed but were never marked completed. */
  unmarked: number;
}

/** Completion over every session that should have happened (cancelled ones included as not completed). */
export const mentoringCompletionRate = (t: MentoringTally) => percentage(t.completed, t.completed + t.cancelled + t.unmarked);

/**
 * Aggregated values: `count` rows share the same `value` (what a SQL `GROUP BY` returns). The weighted helpers below
 * give the same figures as `average`, `scoreDistribution` and `gradedShares` over the expanded list, without loading
 * one row per submission or participant.
 */
export interface CountedValue {
  value: number;
  count: number;
}

/** `average()` (rounded mean, null when empty) over values that occur `count` times each. */
export function weightedAverage(values: readonly CountedValue[]): number | null {
  let sum = 0;
  let n = 0;
  for (const { value, count } of values) {
    sum += value * count;
    n += count;
  }
  return n > 0 ? Math.round(sum / n) : null;
}

/** `scoreDistribution()` over values that occur `count` times each. */
export function weightedScoreDistribution(values: readonly CountedValue[]): Array<{ label: string; value: number }> {
  return SCORE_BANDS.map((band) => ({
    label: band.label,
    value: values.reduce((sum, v) => (Math.round(v.value) >= band.min && Math.round(v.value) <= band.max ? sum + v.count : sum), 0),
  }));
}

/**
 * `gradedShares()` for grouped graded submissions (`grade`, the assignment's `maxScore`, how many): the score as an
 * unrounded percentage; an assignment with no maximum is skipped.
 */
export const gradedShareCounts = (rows: ReadonlyArray<{ grade: number; maxScore: number; count: number }>): CountedValue[] =>
  rows.flatMap((r) => (r.maxScore > 0 ? [{ value: (r.grade / r.maxScore) * 100, count: r.count }] : []));
