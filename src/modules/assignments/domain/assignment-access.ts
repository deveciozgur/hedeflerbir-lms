import { ownedCourseWhere } from "@/modules/learning/domain/program";

/** Assignments an instructor grades: those of a course they own, or of a training they teach. */
export const gradedByWhere = (instructorId: string) => ({
  OR: [{ course: ownedCourseWhere(instructorId) }, { session: { instructorId } }],
});

/** Trainings that can carry an assignment for this user: an instructor's own ones, every one for an admin. */
export const assignableTrainingWhere = (user: { id: string; role: string }) => ({
  course: { status: { not: "DRAFT" as const } },
  ...(user.role === "ADMIN" ? {} : { instructorId: user.id }),
});

/** Assignments this user may edit or delete. Admins manage training assignments; course ones stay with the owner. */
export const manageableAssignmentWhere = (user: { id: string; role: string }) =>
  user.role === "ADMIN" ? { session: assignableTrainingWhere(user) } : gradedByWhere(user.id);

export type AssignmentTarget = { kind: "training" | "course"; id: string };

/** The form's single "Eğitim" field holds either a live training or a course the instructor owns. */
export const targetValue = ({ kind, id }: AssignmentTarget): string => `${kind}:${id}`;

export function parseTarget(value: string): AssignmentTarget | null {
  const match = /^(training|course):([a-z0-9]{1,64})$/i.exec(value);
  return match ? { kind: match[1] as AssignmentTarget["kind"], id: match[2]! } : null;
}

const sameTypes = (a: string[], b: string[]) => a.length === b.length && a.every((type) => b.includes(type));

/** Max score and file types are fixed once someone has submitted: grades and uploads were made against them. */
export const changesLockedFields = (
  current: { maxScore: number; acceptedFileTypes: string[] },
  next: { maxScore: number; acceptedFileTypes: string[] },
): boolean => current.maxScore !== next.maxScore || !sameTypes(current.acceptedFileTypes, next.acceptedFileTypes);
