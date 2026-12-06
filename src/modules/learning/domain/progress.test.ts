import { describe, expect, it } from "vitest";
import { defaultLessonId, lessonCompletion } from "./lessons";
import { trainingCompletion } from "./trainings";

describe("trainingCompletion", () => {
  it("is PRESENT attendances over trainings, 0 without trainings", () => {
    expect(trainingCompletion(0, 0)).toBe(0);
    expect(trainingCompletion(2, 6)).toBe(33);
    expect(trainingCompletion(6, 6)).toBe(100);
  });
});

describe("lessonCompletion / defaultLessonId", () => {
  const lessons = [
    { id: "l1", isCompleted: true },
    { id: "l2", isCompleted: false },
    { id: "l3", isCompleted: false },
  ];

  it("computes the completed share of lessons", () => {
    expect(lessonCompletion([])).toBe(0);
    expect(lessonCompletion(lessons)).toBe(33);
  });

  it("opens the first unfinished lesson, else the first one", () => {
    expect(defaultLessonId(lessons)).toBe("l2");
    expect(defaultLessonId(lessons.map((l) => ({ ...l, isCompleted: true })))).toBe("l1");
    expect(defaultLessonId([])).toBeNull();
  });
});
