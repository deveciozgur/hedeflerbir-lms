import { describe, expect, it } from "vitest";
import { attemptsRemaining, isLate, scoreAttempt, type ScorableQuestion } from "./quiz";

const questions: ScorableQuestion[] = [
  { id: "q1", type: "MULTIPLE_CHOICE", points: 10, options: [{ id: "a", isCorrect: true }, { id: "b", isCorrect: false }] },
  {
    id: "q2",
    type: "MULTIPLE_SELECT",
    points: 20,
    options: [{ id: "c", isCorrect: true }, { id: "d", isCorrect: true }, { id: "e", isCorrect: false }],
  },
  { id: "q3", type: "OPEN_ENDED", points: 50, options: [] },
];

describe("scoreAttempt", () => {
  it("scores a perfect attempt and leaves open-ended questions out of the total", () => {
    const result = scoreAttempt(questions, { q1: ["a"], q2: ["d", "c"], q3: "metin" });
    expect(result).toMatchObject({ earnedPoints: 30, maxPoints: 30, percent: 100 });
    expect(result.results.find((r) => r.questionId === "q3")?.correct).toBeNull();
  });

  it("is all-or-nothing for multiple select", () => {
    expect(scoreAttempt(questions, { q1: ["a"], q2: ["c"] }).earnedPoints).toBe(10);
    expect(scoreAttempt(questions, { q1: ["a"], q2: ["c", "d", "e"] }).earnedPoints).toBe(10);
  });

  it("rejects several picks on a single-choice question and ignores unknown option ids", () => {
    expect(scoreAttempt(questions, { q1: ["a", "b"] }).results[0]?.correct).toBe(false);
    expect(scoreAttempt(questions, { q2: ["c", "d", "zzz"] }).earnedPoints).toBe(20);
  });

  it("treats a text answer on a choice question as unanswered", () => {
    expect(scoreAttempt(questions, { q1: "a" }).earnedPoints).toBe(0);
  });

  it("returns 100% when nothing is auto-scorable", () => {
    expect(scoreAttempt([questions[2]!], {}).percent).toBe(100);
  });
});

describe("attempts and deadlines", () => {
  it("counts the first attempt plus retries", () => {
    expect(attemptsRemaining(2, 1)).toBe(2);
    expect(attemptsRemaining(0, 1)).toBe(0);
  });

  it("allows a short grace period after the time limit", () => {
    const start = new Date("2026-12-06T10:00:00Z");
    expect(isLate(start, 10, new Date("2026-12-06T10:10:20Z"))).toBe(false);
    expect(isLate(start, 10, new Date("2026-12-06T10:11:00Z"))).toBe(true);
    expect(isLate(start, null, new Date("2030-01-01T00:00:00Z"))).toBe(false);
  });
});
