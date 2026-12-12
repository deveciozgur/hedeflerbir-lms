"use server";

import { db } from "@/server/db";
import { recordId } from "@/lib/ids";
import { ownedCourseWhere } from "@/modules/learning/domain/program";
import { requireRole } from "@/server/auth/guards";
import { fail, ok, type ActionResult } from "@/lib/action-result";

export interface QuizResultRow {
  id: string;
  studentName: string;
  score: number;
  isPassed: boolean;
  finishedAt: Date;
  openAnswers: Array<{ prompt: string; answer: string }>;
}

/** Finished attempts of a lesson's quiz, for the instructor who owns its course (curriculum builder). */
export async function getQuizResultsAction(lessonId: unknown): Promise<ActionResult<QuizResultRow[]>> {
  const instructor = await requireRole("INSTRUCTOR");
  const quiz = await db.quiz.findFirst({
    where: { lessonId: recordId(lessonId), lesson: { module: { course: ownedCourseWhere(instructor.id) } } },
    select: {
      questions: { where: { type: "OPEN_ENDED" }, orderBy: { orderIndex: "asc" }, select: { id: true, prompt: true } },
      attempts: {
        where: { finishedAt: { not: null } },
        orderBy: { finishedAt: "desc" },
        take: 200,
        select: { id: true, score: true, isPassed: true, finishedAt: true, answers: true, user: { select: { name: true, surname: true } } },
      },
    },
  });
  if (!quiz) return fail("Quiz bulunamadı.");

  return ok(
    quiz.attempts.map((a) => {
      const answers = (a.answers ?? {}) as Record<string, unknown>;
      return {
        id: a.id,
        studentName: `${a.user.name} ${a.user.surname}`,
        score: a.score ?? 0,
        isPassed: a.isPassed,
        finishedAt: a.finishedAt!,
        openAnswers: quiz.questions.flatMap((q) => {
          const answer = answers[q.id];
          return typeof answer === "string" && answer.trim() ? [{ prompt: q.prompt, answer }] : [];
        }),
      };
    }),
  );
}
