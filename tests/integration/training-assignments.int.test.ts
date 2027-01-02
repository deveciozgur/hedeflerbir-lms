import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createAssignmentAction, deleteAssignmentAction, updateAssignmentAction } from "@/modules/assignments/application/assignment-management.actions";
import { gradeSubmissionAction } from "@/modules/assignments/application/assignment.actions";
import { getAssignmentTargets, getGradingWorkspace, getInstructorAssignments } from "@/modules/assignments/application/instructor-assignments.queries";
import { deleteTrainingAction } from "@/modules/learning/application/training-admin.actions";
import { getInstructorTrainings, getStudentTraining } from "@/modules/learning/application/trainings.queries";
import { createCourse, createTraining, createUser } from "./support/factories";
import { signInAs } from "./support/session";

type User = Awaited<ReturnType<typeof createUser>>;
let admin: User, owner: User, teacher: User, other: User, student: User, suspended: User;
let programId: string;

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const fields = (overrides: Record<string, unknown> = {}) => ({
  title: "Etki planı",
  description: "Tek sayfalık bir plan yükleyin.",
  dueDate: inDays(5),
  maxScore: 100,
  acceptedFileTypes: [] as string[],
  ...overrides,
});
const forTraining = (id: string, overrides: Record<string, unknown> = {}) => fields({ target: `training:${id}`, ...overrides });
const newTraining = () => createTraining({ courseId: programId, instructorId: teacher.id });
const submit = (assignmentId: string) =>
  db.submission.create({ data: { assignmentId, studentId: student.id, fileUrl: "submissions/x.pdf", fileName: "x.pdf", status: "SUBMITTED" } });

/** Creates an assignment as the training's instructor and returns its id. */
async function newAssignment(trainingId: string, overrides: Record<string, unknown> = {}) {
  signInAs(teacher);
  const result = await createAssignmentAction(forTraining(trainingId, overrides));
  if (!result.ok) throw new Error(result.error);
  return result.data.id;
}

beforeAll(async () => {
  admin = await createUser({ role: "ADMIN" });
  owner = await createUser({ role: "INSTRUCTOR" }); // only fills the programme course's instructorId
  teacher = await createUser({ role: "INSTRUCTOR" });
  other = await createUser({ role: "INSTRUCTOR" });
  student = await createUser();
  suspended = await createUser({ isActive: false });
  programId = (await createCourse({ instructorId: owner.id, program: true, students: [student.id, suspended.id] })).id;
});

describe("creating an assignment for a programme training", () => {
  it("lets the training's instructor create it, tells active participants only, and the participant sees it", async () => {
    const training = await newTraining();
    const id = await newAssignment(training.id);

    expect(await db.assignment.findUniqueOrThrow({ where: { id } })).toMatchObject({ courseId: programId, sessionId: training.id });
    const told = await db.notification.findMany({ where: { href: `/assignments/${id}` }, select: { userId: true, type: true } });
    expect(told).toEqual([{ userId: student.id, type: "ASSIGNMENT_CREATED" }]);
    expect((await getStudentTraining(student.id, training.id)).assignments.map((a) => a.id)).toEqual([id]);
    expect(await db.auditLog.count({ where: { action: "assignment.created", targetId: id, actorId: teacher.id } })).toBe(1);
  });

  it("refuses an instructor who doesn't teach the training, the programme course's nominal owner included", async () => {
    const training = await newTraining();
    for (const user of [other, owner]) {
      signInAs(user);
      expect(await createAssignmentAction(forTraining(training.id))).toMatchObject({ ok: false });
      expect(await createAssignmentAction(fields({ target: `course:${programId}` }))).toMatchObject({ ok: false });
    }
    expect(await db.assignment.count({ where: { sessionId: training.id } })).toBe(0);
  });

  it("lets an admin create it, and the training's instructor grades it", async () => {
    const training = await newTraining();
    signInAs(admin);
    const result = await createAssignmentAction(forTraining(training.id));
    if (!result.ok) throw new Error(result.error);
    const submission = await submit(result.data.id);

    signInAs(other);
    expect(await gradeSubmissionAction({ submissionId: submission.id, decision: "GRADED", grade: 90, feedback: "Güzel bir plan." })).toMatchObject({ ok: false });
    signInAs(teacher);
    expect(await gradeSubmissionAction({ submissionId: submission.id, decision: "GRADED", grade: 90, feedback: "Güzel bir plan." })).toMatchObject({ ok: true });
  });

  it("refuses students, mentors, a past deadline and an unknown target", async () => {
    const training = await newTraining();
    for (const user of [student, await createUser({ role: "MENTOR" })]) {
      signInAs(user);
      await expect(createAssignmentAction(forTraining(training.id))).rejects.toThrow();
    }
    signInAs(teacher);
    expect(await createAssignmentAction(forTraining(training.id, { dueDate: inDays(-1) }))).toMatchObject({ ok: false, fieldErrors: { dueDate: expect.any(Array) } });
    expect(await createAssignmentAction(fields({ target: "training:missing" }))).toMatchObject({ ok: false });
    expect(await db.assignment.count({ where: { sessionId: training.id } })).toBe(0);
  });

  it("still lets an instructor add one to a course they own", async () => {
    const course = await createCourse({ instructorId: other.id, students: [student.id] });
    signInAs(other);
    const result = await createAssignmentAction(fields({ target: `course:${course.id}` }));
    if (!result.ok) throw new Error(result.error);
    expect(await db.assignment.findUniqueOrThrow({ where: { id: result.data.id } })).toMatchObject({ courseId: course.id, sessionId: null });
  });

  it("offers and lists the instructor's own trainings only", async () => {
    const training = await newTraining();
    const id = await newAssignment(training.id, { title: "Listede görünen" });
    expect((await getAssignmentTargets(teacher.id)).map((t) => t.value)).toContain(`training:${training.id}`);
    expect((await getAssignmentTargets(owner.id))).toEqual([]);
    expect((await getInstructorTrainings(teacher.id)).find((t) => t.id === training.id)?.assignments).toHaveLength(1);
    expect(await getInstructorTrainings(owner.id)).toEqual([]);
    expect((await getInstructorAssignments(teacher.id)).find((a) => a.id === id)?.courseTitle).toBe(training.title);
    expect((await getGradingWorkspace(teacher.id, id)).courseTitle).toBe(training.title);
  });
});

describe("editing an assignment", () => {
  it("is limited to the training's instructor and admins", async () => {
    const id = await newAssignment((await newTraining()).id);
    signInAs(other);
    expect(await updateAssignmentAction(id, fields({ title: "Ele geçirildi" }))).toMatchObject({ ok: false });
    signInAs(admin);
    expect(await updateAssignmentAction(id, fields({ title: "Yönetici düzeltti", maxScore: 50 }))).toMatchObject({ ok: true });
    expect(await db.assignment.findUniqueOrThrow({ where: { id } })).toMatchObject({ title: "Yönetici düzeltti", maxScore: 50 });
  });

  it("keeps max score and file types once someone submitted, and still moves the deadline", async () => {
    const id = await newAssignment((await newTraining()).id);
    await submit(id);
    expect(await updateAssignmentAction(id, fields({ maxScore: 10 }))).toMatchObject({ ok: false });
    expect(await updateAssignmentAction(id, fields({ acceptedFileTypes: ["pdf"] }))).toMatchObject({ ok: false });
    const dueDate = inDays(9);
    expect(await updateAssignmentAction(id, fields({ dueDate }))).toMatchObject({ ok: true });
    expect(await db.assignment.findUniqueOrThrow({ where: { id } })).toMatchObject({ maxScore: 100, acceptedFileTypes: [], dueDate: new Date(dueDate) });
  });

  it("clears the reminder for the old deadline only when the deadline moves", async () => {
    const id = await newAssignment((await newTraining()).id);
    const due = { href: `/assignments/${id}`, type: "ASSIGNMENT_DUE" as const };
    await db.notification.create({ data: { ...due, userId: student.id, title: "Son gün yaklaşıyor", body: "x" } });
    const { dueDate } = await db.assignment.findUniqueOrThrow({ where: { id } });
    await updateAssignmentAction(id, fields({ title: "Yalnızca başlık", dueDate: dueDate.toISOString() }));
    expect(await db.notification.count({ where: due })).toBe(1);
    await updateAssignmentAction(id, fields({ dueDate: inDays(8) }));
    expect(await db.notification.count({ where: due })).toBe(0);
  });

  it("lets a title be corrected after the deadline without moving it", async () => {
    const id = await newAssignment((await newTraining()).id);
    const past = new Date(inDays(-2));
    await db.assignment.update({ where: { id }, data: { dueDate: past } });
    expect(await updateAssignmentAction(id, fields({ title: "Düzeltilmiş", dueDate: past.toISOString() }))).toMatchObject({ ok: true });
    expect(await updateAssignmentAction(id, fields({ dueDate: inDays(-1) }))).toMatchObject({ ok: false });
  });
});

describe("deleting", () => {
  it("removes an assignment nobody submitted to, with its notifications", async () => {
    const id = await newAssignment((await newTraining()).id);
    signInAs(other);
    expect(await deleteAssignmentAction(id)).toMatchObject({ ok: false });
    signInAs(teacher);
    expect(await deleteAssignmentAction(id)).toMatchObject({ ok: true });
    expect(await db.assignment.count({ where: { id } })).toBe(0);
    expect(await db.notification.count({ where: { href: `/assignments/${id}` } })).toBe(0);
  });

  it("keeps an assignment that has a submission", async () => {
    const id = await newAssignment((await newTraining()).id);
    await submit(id);
    for (const user of [teacher, admin]) {
      signInAs(user);
      expect(await deleteAssignmentAction(id)).toMatchObject({ ok: false });
    }
    expect(await db.submission.count({ where: { assignmentId: id } })).toBe(1);
  });

  it("deletes a training together with its unsubmitted assignments", async () => {
    const training = await newTraining();
    const id = await newAssignment(training.id);
    signInAs(admin);
    expect(await deleteTrainingAction(training.id)).toMatchObject({ ok: true });
    expect(await db.assignment.count({ where: { id } })).toBe(0);
  });

  it("keeps the training and all its assignments when one has a submission or the roll call is taken", async () => {
    const submitted = await newTraining();
    await newAssignment(submitted.id);
    await submit(await newAssignment(submitted.id));
    const rolled = await newTraining();
    await newAssignment(rolled.id);
    await db.sessionAttendance.create({ data: { sessionId: rolled.id, studentId: student.id, status: "PRESENT" } });
    signInAs(admin);
    expect(await deleteTrainingAction(submitted.id)).toMatchObject({ ok: false });
    expect(await deleteTrainingAction(rolled.id)).toMatchObject({ ok: false });
    expect(await db.assignment.count({ where: { sessionId: submitted.id } })).toBe(2);
    expect(await db.assignment.count({ where: { sessionId: rolled.id } })).toBe(1);
  });
});
