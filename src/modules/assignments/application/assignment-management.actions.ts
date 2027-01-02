"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { recordId } from "@/lib/ids";
import { ownedCourseWhere, participantEnrollmentWhere } from "@/modules/learning/domain/program";
import { recordAudit } from "@/server/audit";
import { requireRole } from "@/server/auth/guards";
import { db, isRestrictViolation } from "@/server/db";
import { assignableTrainingWhere, changesLockedFields, manageableAssignmentWhere, parseTarget } from "../domain/assignment-access";
import { assignmentFieldsSchema, assignmentInputSchema } from "../domain/schemas";

const PAST_DUE = ["Gelecek bir tarih seçin."];

/**
 * Only the admin stays on the page that lists the assignment. The instructor is sent to another page, and a
 * revalidation here would first re-render the page they are leaving (a 404 once its assignment is deleted).
 */
const revalidateFor = (role: Role) => {
  if (role === "ADMIN") revalidatePath("/admin/trainings");
};

/** The course an assignment goes into, and its training when it belongs to one. */
async function resolveTarget(user: { id: string; role: Role }, value: string) {
  const target = parseTarget(value);
  if (!target) return null;
  if (target.kind === "training") {
    const training = await db.courseSession.findFirst({ where: { id: target.id, ...assignableTrainingWhere(user) }, select: { id: true, courseId: true } });
    return training && { courseId: training.courseId, sessionId: training.id };
  }
  if (user.role !== "INSTRUCTOR") return null;
  const course = await db.course.findFirst({ where: { id: target.id, ...ownedCourseWhere(user.id) }, select: { id: true } });
  return course && { courseId: course.id, sessionId: null };
}

export async function createAssignmentAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireRole("INSTRUCTOR", "ADMIN");

  const parsed = assignmentInputSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);
  const { target: targetInput, dueDate: dueInput, ...fields } = parsed.data;

  const dueDate = new Date(dueInput);
  if (dueDate.getTime() <= Date.now()) return fail("Teslim tarihi gelecekte olmalı.", { dueDate: PAST_DUE });

  const target = await resolveTarget(user, targetInput);
  if (!target) return fail("Bu eğitim için ödev tanımlama yetkiniz yok.", { target: ["Listeden bir eğitim seçin."] });

  const { assignment, notified } = await db.$transaction(async (tx) => {
    const created = await tx.assignment.create({ data: { ...fields, ...target, dueDate }, select: { id: true, title: true } });
    const enrolled = await tx.enrollment.findMany({ where: { courseId: target.courseId, ...participantEnrollmentWhere }, select: { studentId: true } });
    await tx.notification.createMany({
      data: enrolled.map(({ studentId }) => ({
        userId: studentId,
        type: "ASSIGNMENT_CREATED" as const,
        title: "Yeni ödev",
        body: created.title,
        href: `/assignments/${created.id}`,
      })),
    });
    return { assignment: created, notified: enrolled.length };
  });
  await recordAudit({
    action: "assignment.created",
    actorId: user.id,
    targetType: "assignment",
    targetId: assignment.id,
    metadata: { title: assignment.title, dueDate: dueDate.toISOString(), notified },
  });

  revalidateFor(user.role);
  return ok({ id: assignment.id });
}

export async function updateAssignmentAction(assignmentId: unknown, input: unknown): Promise<ActionResult> {
  const user = await requireRole("INSTRUCTOR", "ADMIN");

  const parsed = assignmentFieldsSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);
  const { dueDate: dueInput, ...fields } = parsed.data;

  const current = await db.assignment.findFirst({
    where: { id: recordId(assignmentId), ...manageableAssignmentWhere(user) },
    select: { id: true, dueDate: true, maxScore: true, acceptedFileTypes: true },
  });
  if (!current) return fail("Ödev bulunamadı.");

  // The form edits minutes, so an untouched deadline may differ from the stored one by seconds.
  const dueDate = new Date(dueInput);
  const dueChanged = Math.floor(dueDate.getTime() / 60_000) !== Math.floor(current.dueDate.getTime() / 60_000);
  if (dueChanged && dueDate.getTime() <= Date.now()) return fail("Teslim tarihi gelecekte olmalı.", { dueDate: PAST_DUE });

  const locked = changesLockedFields(current, fields);
  const updated = await db.$transaction(async (tx) => {
    const { count } = await tx.assignment.updateMany({
      // Conditional on "nobody submitted yet", so a submission made since the form opened keeps its rules.
      where: { id: current.id, ...(locked ? { submissions: { none: {} } } : {}) },
      data: { ...fields, ...(dueChanged ? { dueDate } : {}) },
    });
    // Reminders are sent once per assignment; the one for the old deadline must not block the new one.
    if (count > 0 && dueChanged) await tx.notification.deleteMany({ where: { type: "ASSIGNMENT_DUE", href: `/assignments/${current.id}` } });
    return count > 0;
  });
  if (!updated) return fail("Bu ödeve teslim yapıldı; azami puan ve dosya türleri artık değiştirilemez.");

  await recordAudit({
    action: "assignment.updated",
    actorId: user.id,
    targetType: "assignment",
    targetId: current.id,
    metadata: { title: fields.title, ...(dueChanged ? { dueDate: dueDate.toISOString() } : {}) },
  });
  revalidatePath("/instructor/assignments", "layout");
  revalidateFor(user.role);
  return ok(undefined);
}

export async function deleteAssignmentAction(assignmentId: unknown): Promise<ActionResult> {
  const user = await requireRole("INSTRUCTOR", "ADMIN");
  const current = await db.assignment.findFirst({
    where: { id: recordId(assignmentId), ...manageableAssignmentWhere(user) },
    select: { id: true, title: true, lesson: { select: { id: true } } },
  });
  if (!current) return fail("Ödev bulunamadı.");
  if (current.lesson) return fail("Bu ödev bir derse bağlı. Önce müfredattan dersi kaldırın.");

  const submittedFail = () => fail("Bu ödeve teslim yapıldı; silinirse teslimler kaybolur. Ödevi düzenleyebilirsin.");
  try {
    const deleted = await db.$transaction(async (tx) => {
      const { count } = await tx.assignment.deleteMany({ where: { id: current.id, submissions: { none: {} } } });
      if (count > 0) await tx.notification.deleteMany({ where: { href: `/assignments/${current.id}` } });
      return count > 0;
    });
    if (!deleted) return submittedFail();
  } catch (error) {
    if (isRestrictViolation(error)) return submittedFail(); // a submission arrived during the delete
    throw error;
  }

  await recordAudit({ action: "assignment.deleted", actorId: user.id, targetType: "assignment", targetId: current.id, metadata: { title: current.title } });
  revalidateFor(user.role);
  return ok(undefined);
}
