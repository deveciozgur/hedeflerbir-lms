"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { recordId } from "@/lib/ids";
import { participantEnrollmentWhere, ownedCourseWhere } from "@/modules/learning/domain/program";
import { requireRole } from "@/server/auth/guards";
import { recordAudit } from "@/server/audit";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { awardBadgesSafely } from "@/modules/engagement/application/badges.service";
import { COMPLETION_RULE } from "../domain/lessons";
import { isWatched } from "../domain/recording";
import { parseResourceLines } from "../domain/resources";
import { attendanceInputSchema, lessonProgressSchema, sessionInputSchema, watchProgressSchema } from "../domain/schemas";
import { rollCallChanges, type RollCallRecord } from "../domain/attendance";
import { chunk } from "@/lib/chunk";

/** Roll-call rows per bulk query: about 3,000 bind parameters, far under Postgres's 32,767. */
const ROLL_CALL_CHUNK = 1_000;
import { completeLesson, recordWatchTime } from "./course-completion.service";

// ───────────────────────────── Student: watch progress ─────────────────────────────

export async function saveWatchProgressAction(input: unknown): Promise<ActionResult<{ completed: boolean }>> {
  const student = await requireRole("STUDENT");
  const parsed = watchProgressSchema.safeParse(input);
  if (!parsed.success) return fail("Geçersiz ilerleme verisi.");
  const { sessionId, positionSeconds, durationSeconds } = parsed.data;

  const session = await db.courseSession.findFirst({
    where: { id: sessionId, recordingUrl: { not: null }, course: { enrollments: { some: { studentId: student.id } } } },
    select: { id: true, lessonViews: { where: { userId: student.id }, select: { completed: true, positionSeconds: true } } },
  });
  if (!session) return fail("Ders kaydı bulunamadı.");

  // Completion is sticky — re-watching the intro must not un-finish a lesson.
  const wasCompleted = session.lessonViews[0]?.completed ?? false;
  await recordWatchTime(student.id, positionSeconds - (session.lessonViews[0]?.positionSeconds ?? 0));
  const completed = wasCompleted || isWatched(positionSeconds, durationSeconds);
  const position = Math.floor(positionSeconds);

  await db.lessonView.upsert({
    where: { userId_sessionId: { userId: student.id, sessionId } },
    create: { userId: student.id, sessionId, positionSeconds: position, completed },
    update: { positionSeconds: position, completed },
  });
  if (completed && !wasCompleted) after(() => awardBadgesSafely([student.id]));
  // Intentionally no revalidatePath: refreshing the RSC tree every 15 s would disturb playback.
  return ok({ completed });
}

// ───────────────────────────── Student: lessons ─────────────────────────────

/** Lesson the student may access: in an enrolled, non-draft course. */
const enrolledLessonWhere = (lessonId: string, studentId: string) => ({
  id: lessonId,
  module: { course: { status: { not: "DRAFT" as const }, enrollments: { some: { studentId } } } },
});

const revalidatePlayer = (slug: string) => {
  revalidatePath(`/courses/${slug}`);
  revalidatePath("/courses");
  revalidatePath("/dashboard");
};

export async function saveLessonProgressAction(input: unknown): Promise<ActionResult<{ completed: boolean; certificateCode: string | null }>> {
  const student = await requireRole("STUDENT");
  const parsed = lessonProgressSchema.safeParse(input);
  if (!parsed.success) return fail("Geçersiz ilerleme verisi.");
  const { lessonId, positionSeconds, durationSeconds } = parsed.data;

  const lesson = await db.lesson.findFirst({
    where: { ...enrolledLessonWhere(lessonId, student.id), type: "VIDEO" },
    select: { id: true, module: { select: { course: { select: { slug: true } } } }, progress: { where: { userId: student.id }, select: { isCompleted: true, lastWatchedSecond: true } } },
  });
  if (!lesson) return fail("Ders bulunamadı.");

  const previous = lesson.progress[0];
  const position = Math.floor(positionSeconds);
  await recordWatchTime(student.id, position - (previous?.lastWatchedSecond ?? 0));
  await db.lessonProgress.upsert({
    where: { userId_lessonId: { userId: student.id, lessonId } },
    create: { userId: student.id, lessonId, lastWatchedSecond: position },
    update: { lastWatchedSecond: position },
  });

  if (previous?.isCompleted || !isWatched(positionSeconds, durationSeconds)) return ok({ completed: previous?.isCompleted ?? false, certificateCode: null });
  const result = await completeLesson(student.id, lessonId);
  after(() => awardBadgesSafely([student.id]));
  revalidatePlayer(lesson.module.course.slug);
  return ok({ completed: true, certificateCode: result.certificateCode });
}

/** For lessons without an automatic signal (articles, live sessions) or embedded videos we can't track. */
export async function markLessonCompleteAction(lessonId: unknown): Promise<ActionResult<{ certificateCode: string | null }>> {
  const student = await requireRole("STUDENT");
  const lesson = await db.lesson.findFirst({
    where: enrolledLessonWhere(recordId(lessonId), student.id),
    select: { id: true, type: true, module: { select: { course: { select: { slug: true } } } } },
  });
  if (!lesson) return fail("Ders bulunamadı.");
  const rule = COMPLETION_RULE[lesson.type];
  if (rule === "quizPassed" || rule === "submitted") {
    return fail(rule === "quizPassed" ? "Quiz geçildiğinde ders otomatik tamamlanır." : "Ödev teslim edildiğinde ders otomatik tamamlanır.");
  }

  const result = await completeLesson(student.id, lesson.id);
  revalidatePlayer(lesson.module.course.slug);
  return ok({ certificateCode: result.certificateCode });
}

// ───────────────────────────── Instructor: sessions ─────────────────────────────

type SessionFields = {
  title: string;
  description: string | null;
  scheduleDate: Date;
  durationMinutes: number;
  meetingUrl: string | null;
  recordingUrl: string | null;
  resources: ReturnType<typeof parseResourceLines>["resources"];
};

function parseSessionInput(input: unknown): ActionResult<SessionFields> {
  const parsed = sessionInputSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);

  const { resources, invalidLines } = parseResourceLines(parsed.data.resources);
  if (invalidLines.length > 0) {
    return fail("Bazı kaynak satırları geçersiz.", {
      resources: [`Satır ${invalidLines.join(", ")}: "Başlık | https://…" biçiminde yazın.`],
    });
  }

  return ok({
    title: parsed.data.title,
    description: parsed.data.description || null,
    scheduleDate: new Date(parsed.data.scheduleDate),
    durationMinutes: parsed.data.durationMinutes,
    meetingUrl: parsed.data.meetingUrl,
    recordingUrl: parsed.data.recordingUrl,
    resources,
  });
}

const revalidateCourse = (courseId: string) => {
  revalidatePath(`/instructor/courses/${courseId}`);
  revalidatePath("/instructor/courses");
  revalidatePath("/courses", "layout");
  revalidatePath("/dashboard");
};

async function notifyRecordingPublished(courseId: string, slug: string, sessionTitle: string) {
  const enrollments = await db.enrollment.findMany({ where: { courseId, ...participantEnrollmentWhere }, select: { studentId: true } });
  await db.notification.createMany({
    data: enrollments.map(({ studentId }) => ({
      userId: studentId,
      type: "SYSTEM" as const,
      title: "Ders kaydı yayında",
      body: sessionTitle,
      href: `/courses/${slug}`,
    })),
  });
}

export async function createSessionAction(courseId: unknown, input: unknown): Promise<ActionResult<{ id: string }>> {
  const instructor = await requireRole("INSTRUCTOR");
  const fields = parseSessionInput(input);
  if (!fields.ok) return fields;

  const course = await db.course.findFirst({
    where: { id: recordId(courseId), ...ownedCourseWhere(instructor.id) },
    select: { id: true, slug: true },
  });
  if (!course) return fail("Bu eğitimi düzenleme yetkiniz yok.");

  const session = await db.$transaction(async (tx) => {
    const last = await tx.courseSession.findFirst({
      where: { courseId: course.id },
      orderBy: { order: "desc" },
      select: { order: true },
    });
    return tx.courseSession.create({
      data: { courseId: course.id, order: (last?.order ?? 0) + 1, ...fields.data },
      select: { id: true },
    });
  });

  if (fields.data.recordingUrl) await notifyRecordingPublished(course.id, course.slug, fields.data.title);
  revalidateCourse(course.id);
  return ok({ id: session.id });
}

export async function updateSessionAction(sessionId: unknown, input: unknown): Promise<ActionResult> {
  const instructor = await requireRole("INSTRUCTOR");
  const fields = parseSessionInput(input);
  if (!fields.ok) return fields;

  const existing = await db.courseSession.findFirst({
    where: { id: recordId(sessionId), course: ownedCourseWhere(instructor.id) },
    select: { id: true, recordingUrl: true, course: { select: { id: true, slug: true } } },
  });
  if (!existing) return fail("Oturum bulunamadı.");

  await db.courseSession.update({ where: { id: existing.id }, data: fields.data });

  if (!existing.recordingUrl && fields.data.recordingUrl) {
    await notifyRecordingPublished(existing.course.id, existing.course.slug, fields.data.title);
  }
  revalidateCourse(existing.course.id);
  return ok(undefined);
}

// ───────────────────────────── Instructor: attendance ─────────────────────────────

/** Roll call for a live training: admins for any training, instructors for their own courses or sessions. */
export interface RollCallData {
  roster: Array<{ id: string; name: string; surname: string; avatarUrl: string | null }>;
  attendance: Array<{ studentId: string; status: RollCallRecord["status"] }>;
}

/**
 * The roll-call dialog's data, loaded when it opens (admin trainings page) so the page itself carries only counts:
 * current participants (active STUDENT accounts) by name, and every saved roll-call row of the training.
 */
export async function getRollCallAction(sessionId: unknown): Promise<ActionResult<RollCallData>> {
  const user = await requireRole("INSTRUCTOR", "ADMIN");
  const session = await db.courseSession.findFirst({
    where: {
      id: recordId(sessionId),
      ...(user.role === "INSTRUCTOR" ? { OR: [{ course: ownedCourseWhere(user.id) }, { instructorId: user.id }] } : {}),
    },
    select: {
      attendances: { select: { studentId: true, status: true } },
      course: {
        select: {
          enrollments: {
            where: participantEnrollmentWhere,
            orderBy: { student: { name: "asc" } },
            select: { student: { select: { id: true, name: true, surname: true, avatarUrl: true } } },
          },
        },
      },
    },
  });
  if (!session) return fail("Oturum bulunamadı.");
  return ok({ roster: session.course.enrollments.map((e) => e.student), attendance: session.attendances });
}

export async function saveAttendanceAction(input: unknown): Promise<ActionResult<{ saved: number }>> {
  const user = await requireRole("INSTRUCTOR", "ADMIN");
  const parsed = attendanceInputSchema.safeParse(input);
  if (!parsed.success) return fail("Geçersiz yoklama verisi.");

  const session = await db.courseSession.findFirst({
    where: {
      id: parsed.data.sessionId,
      ...(user.role === "INSTRUCTOR" ? { OR: [{ course: ownedCourseWhere(user.id) }, { instructorId: user.id }] } : {}),
    },
    select: { id: true, scheduleDate: true, course: { select: { id: true, enrollments: { select: { studentId: true } } } } },
  });
  if (!session) return fail("Oturum bulunamadı.");
  if (session.scheduleDate > new Date()) return fail("Yoklama ders başladıktan sonra alınabilir.");

  const enrolled = new Set(session.course.enrollments.map((e) => e.studentId));
  const submitted = parsed.data.records.filter((r) => enrolled.has(r.studentId));

  // Bulk writes, a few queries per 1,000 rows whatever the cohort size. Rows whose saved status already matches
  // are skipped, so a re-sent roll call writes nothing and syncs no badges.
  const changed = await db.$transaction(
    async (tx) => {
      const rows: RollCallRecord[] = [];
      for (const part of chunk(submitted, ROLL_CALL_CHUNK)) {
        const saved = await tx.sessionAttendance.findMany({
          where: { sessionId: session.id, studentId: { in: part.map((r) => r.studentId) } },
          select: { studentId: true, status: true },
        });
        const diff = rollCallChanges(saved, part);
        if (diff.length === 0) continue;
        // New rows first (a concurrent roll call may have created some: skipped here, set by the update below).
        await tx.sessionAttendance.createMany({ data: diff.map((r) => ({ sessionId: session.id, ...r })), skipDuplicates: true });
        for (const status of ["PRESENT", "ABSENT", "EXCUSED"] as const) {
          const ids = diff.filter((r) => r.status === status).map((r) => r.studentId);
          if (ids.length) await tx.sessionAttendance.updateMany({ where: { sessionId: session.id, studentId: { in: ids } }, data: { status } });
        }
        rows.push(...diff);
      }
      return rows;
    },
    { timeout: 60_000, maxWait: 10_000 },
  );

  const totals = await db.sessionAttendance.groupBy({ by: ["status"], where: { sessionId: session.id }, _count: true });
  const total = (status: string) => totals.find((t) => t.status === status)?._count ?? 0;
  await recordAudit({
    action: "attendance.saved",
    actorId: user.id,
    targetType: "session",
    targetId: session.id,
    metadata: { changed: changed.length, present: total("PRESENT"), absent: total("ABSENT"), excused: total("EXCUSED") },
  });
  // Only students whose status changed: a correction to ABSENT takes back the rule-earned badge.
  if (changed.length) after(() => awardBadgesSafely(changed.map((r) => r.studentId)));
  revalidatePath(`/instructor/courses/${session.course.id}`);
  revalidatePath("/instructor"); // dashboard quick roll call
  revalidatePath("/admin", "layout");
  revalidatePath("/trainings", "layout");
  revalidatePath("/dashboard");
  return ok({ saved: changed.length });
}
