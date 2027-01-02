"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db, isRestrictViolation } from "@/server/db";
import { recordId } from "@/lib/ids";
import { requireRole } from "@/server/auth/guards";
import { recordAudit } from "@/server/audit";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { badgeByCode } from "@/modules/engagement/domain/badges";
import { trainingInputSchema } from "../domain/training-schemas";
import { participantEnrollmentWhere } from "../domain/program";
import { enrollInProgram, resolveProgramCourseId } from "./program.service";

const revalidateTrainings = () => {
  revalidatePath("/admin", "layout");
  revalidatePath("/trainings", "layout");
  revalidatePath("/instructor", "layout");
  revalidatePath("/dashboard");
};

async function parseTraining(input: unknown) {
  const parsed = trainingInputSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);
  const { badgeCode, scheduleDate, topics, ...data } = parsed.data;
  if (badgeCode && !badgeByCode(badgeCode)) return fail("Geçersiz rozet.", { badgeCode: ["Listeden bir rozet seçin."] });

  const instructor = await db.user.findFirst({ where: { id: data.instructorId, role: "INSTRUCTOR", isActive: true }, select: { id: true } });
  if (!instructor) return fail("Eğitmen bulunamadı.", { instructorId: ["Aktif bir eğitmen seçin."] });

  return ok({ ...data, topics: topics || null, scheduleDate: new Date(scheduleDate), badgeCode: badgeCode || null });
}

export async function createTrainingAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const admin = await requireRole("ADMIN");
  const fields = await parseTraining(input);
  if (!fields.ok) return fields;

  const courseId = await resolveProgramCourseId(fields.data.instructorId);
  const append = () =>
    db.$transaction(async (tx) => {
      const last = await tx.courseSession.findFirst({ where: { courseId }, orderBy: { order: "desc" }, select: { order: true } });
      return tx.courseSession.create({ data: { ...fields.data, courseId, order: (last?.order ?? 0) + 1 }, select: { id: true } });
    });
  // Two admins adding a training at once compute the same next `order` (unique per course): retry with a fresh read.
  let training: { id: string } | undefined;
  for (let attempt = 1; !training; attempt++) {
    try {
      training = await append();
    } catch (error) {
      const orderClash = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
      if (!orderClash || attempt >= 3) throw error;
    }
  }

  // Every participant is in the programme; they hear about new trainings right away.
  await enrollInProgram();
  const enrolled = await db.enrollment.findMany({ where: { courseId, ...participantEnrollmentWhere }, select: { studentId: true } });
  await db.notification.createMany({
    data: enrolled.map(({ studentId }) => ({ userId: studentId, type: "SYSTEM" as const, title: "Yeni canlı eğitim", body: fields.data.title, href: `/trainings/${training.id}` })),
  });
  await recordAudit({ action: "training.created", actorId: admin.id, targetType: "session", targetId: training.id, metadata: { title: fields.data.title } });
  revalidateTrainings();
  return ok(training);
}

export async function updateTrainingAction(sessionId: unknown, input: unknown): Promise<ActionResult> {
  const admin = await requireRole("ADMIN");
  const fields = await parseTraining(input);
  if (!fields.ok) return fields;
  const existing = await db.courseSession.findUnique({ where: { id: recordId(sessionId) }, select: { id: true } });
  if (!existing) return fail("Eğitim bulunamadı.");

  await db.courseSession.update({ where: { id: existing.id }, data: fields.data });
  await recordAudit({ action: "training.updated", actorId: admin.id, targetType: "session", targetId: existing.id, metadata: { title: fields.data.title } });
  revalidateTrainings();
  return ok(undefined);
}

/** Rolls the delete transaction back when history appeared in between. */
class TrainingHasHistory extends Error {}

export async function deleteTrainingAction(sessionId: unknown): Promise<ActionResult> {
  const admin = await requireRole("ADMIN");
  const training = await db.courseSession.findUnique({
    where: { id: recordId(sessionId) },
    select: {
      id: true,
      title: true,
      courseId: true,
      _count: { select: { attendances: true } },
      assignments: { select: { id: true, _count: { select: { submissions: true } } } },
    },
  });
  if (!training) return fail("Eğitim bulunamadı.");

  // Deleting would cascade the roll call away: attendance %, reports and badges lose their basis. Only trainings
  // without history can go. Their assignments go too: unlinked ones would stay open with nobody able to grade them.
  const submissions = training.assignments.reduce((sum, a) => sum + a._count.submissions, 0);
  if (training._count.attendances > 0 || submissions > 0) {
    return fail("Bu eğitimin yoklaması ya da ödev teslimleri var; silinirse katılım ve not geçmişi kaybolur. Tarihini veya bilgilerini düzenleyebilirsin.");
  }

  // Conditional deletes: a roll call or submission saved since the check keeps the training (Restrict backs it up)
  // and rolls the assignment delete back.
  const historyFail = () => fail("Bu eğitimin yoklaması ya da ödev teslimleri var; silinirse katılım ve not geçmişi kaybolur. Tarihini veya bilgilerini düzenleyebilirsin.");
  try {
    await db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({ where: { sessionId: training.id, submissions: { none: {} } } });
      const { count } = await tx.courseSession.deleteMany({ where: { id: training.id, attendances: { none: {} }, assignments: { none: {} } } });
      if (count === 0) throw new TrainingHasHistory();
      await tx.notification.deleteMany({ where: { href: { in: training.assignments.map((a) => `/assignments/${a.id}`) } } });
    });
  } catch (error) {
    if (error instanceof TrainingHasHistory || isRestrictViolation(error)) return historyFail();
    throw error;
  }
  await recordAudit({ action: "training.deleted", actorId: admin.id, targetType: "course", targetId: training.courseId, metadata: { title: training.title, assignments: training.assignments.length } });
  revalidateTrainings();
  return ok(undefined);
}
