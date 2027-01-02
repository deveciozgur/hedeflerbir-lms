import "server-only";
import { notFound } from "next/navigation";
import { db } from "@/server/db";
import { ownedCourseWhere } from "@/modules/learning/domain/program";
import { formatDateTime } from "@/lib/format";
import { assignableTrainingWhere, gradedByWhere, targetValue } from "../domain/assignment-access";
import type { SubmissionStatus } from "../domain/submission-status";

export interface AssignmentTargetOption {
  value: string;
  label: string;
  group: "Canlı eğitimler" | "Kurslar";
}

/** Where the instructor can add an assignment: the trainings they teach, then the courses they own. */
export async function getAssignmentTargets(instructorId: string): Promise<AssignmentTargetOption[]> {
  const [trainings, courses] = await Promise.all([
    db.courseSession.findMany({
      where: assignableTrainingWhere({ id: instructorId, role: "INSTRUCTOR" }),
      orderBy: { scheduleDate: "asc" },
      select: { id: true, title: true, scheduleDate: true },
    }),
    db.course.findMany({ where: ownedCourseWhere(instructorId), select: { id: true, title: true }, orderBy: { title: "asc" } }),
  ]);
  return [
    ...trainings.map((t) => ({ value: targetValue({ kind: "training", id: t.id }), label: `${t.title} (${formatDateTime(t.scheduleDate)})`, group: "Canlı eğitimler" as const })),
    ...courses.map((c) => ({ value: targetValue({ kind: "course", id: c.id }), label: c.title, group: "Kurslar" as const })),
  ];
}

export interface InstructorAssignmentRow {
  id: string;
  title: string;
  courseTitle: string;
  dueDate: Date;
  maxScore: number;
  enrolled: number;
  submitted: number;
  awaitingReview: number;
  graded: number;
}

export async function getInstructorAssignments(instructorId: string): Promise<InstructorAssignmentRow[]> {
  const ownedBy = gradedByWhere(instructorId);
  const [assignments, counts] = await Promise.all([
    db.assignment.findMany({
      where: ownedBy,
      orderBy: { dueDate: "desc" },
      select: {
        id: true,
        title: true,
        dueDate: true,
        maxScore: true,
        session: { select: { title: true } },
        course: { select: { title: true, _count: { select: { enrollments: true } } } },
      },
    }),
    db.submission.groupBy({ by: ["assignmentId", "status"], where: { assignment: ownedBy }, _count: { _all: true } }),
  ]);

  const countOf = (assignmentId: string, status: SubmissionStatus) =>
    counts.find((c) => c.assignmentId === assignmentId && c.status === status)?._count._all ?? 0;

  return assignments.map((a) => {
    const awaitingReview = countOf(a.id, "SUBMITTED");
    const graded = countOf(a.id, "GRADED");
    return {
      id: a.id,
      title: a.title,
      courseTitle: a.session?.title ?? a.course.title,
      dueDate: a.dueDate,
      maxScore: a.maxScore,
      enrolled: a.course._count.enrollments,
      submitted: awaitingReview + graded + countOf(a.id, "RETURNED"),
      awaitingReview,
      graded,
    };
  });
}

export interface RosterEntry {
  student: { id: string; name: string; surname: string; avatarUrl: string | null };
  submission: {
    id: string;
    status: SubmissionStatus;
    fileName: string | null;
    note: string | null;
    grade: number | null;
    feedback: string | null;
    submittedAt: Date;
  } | null;
}

export interface GradingWorkspace {
  id: string;
  title: string;
  description: string;
  courseTitle: string;
  dueDate: Date;
  maxScore: number;
  acceptedFileTypes: string[];
  roster: RosterEntry[];
}

/** Review queue order: awaiting review → returned → graded → not submitted. */
const REVIEW_PRIORITY: Record<SubmissionStatus | "NONE", number> = { SUBMITTED: 0, RETURNED: 1, GRADED: 2, NONE: 3 };

export async function getGradingWorkspace(instructorId: string, assignmentId: string): Promise<GradingWorkspace> {
  const row = await db.assignment.findFirst({
    where: { id: assignmentId, ...gradedByWhere(instructorId) },
    select: {
      id: true,
      title: true,
      description: true,
      dueDate: true,
      maxScore: true,
      acceptedFileTypes: true,
      session: { select: { title: true } },
      course: {
        select: {
          title: true,
          enrollments: {
            select: { student: { select: { id: true, name: true, surname: true, avatarUrl: true } } },
          },
        },
      },
      submissions: {
        select: {
          id: true,
          studentId: true,
          status: true,
          fileName: true,
          note: true,
          grade: true,
          feedback: true,
          submittedAt: true,
        },
      },
    },
  });
  if (!row) notFound();

  const byStudent = new Map(row.submissions.map(({ studentId, ...submission }) => [studentId, submission]));
  const roster = row.course.enrollments
    .map(({ student }) => ({ student, submission: byStudent.get(student.id) ?? null }))
    .sort(
      (a, b) =>
        REVIEW_PRIORITY[a.submission?.status ?? "NONE"] - REVIEW_PRIORITY[b.submission?.status ?? "NONE"] ||
        a.student.name.localeCompare(b.student.name, "tr"),
    );

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    courseTitle: row.session?.title ?? row.course.title,
    dueDate: row.dueDate,
    maxScore: row.maxScore,
    acceptedFileTypes: row.acceptedFileTypes,
    roster,
  };
}
