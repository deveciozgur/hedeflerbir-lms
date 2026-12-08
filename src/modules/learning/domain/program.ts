/**
 * The bootcamp runs as one programme course (created with the first training). Its `instructorId` is
 * only whoever that first training's instructor was, so it never grants rights: programme trainings
 * belong to their own `CourseSession.instructorId`. Course ownership applies to every other course.
 */
export const PROGRAM_SLUG = "hedeflerbir-2026";

/** Prisma `where` for the courses an instructor owns (spread into a `CourseWhereInput`). */
export const ownedCourseWhere = (instructorId: string) => ({ instructorId, slug: { not: PROGRAM_SLUG } });

/** Same rule for an already loaded course. */
/**
 * Prisma `where` for enrollments whose student should hear about course news: active participants only.
 * Enrollments outlive a suspension or a role change (history), but those accounts can't sign in to read it.
 */
export const notifiableEnrollmentWhere = { student: { isActive: true, role: "STUDENT" as const } };

export const ownsCourse = (course: { instructorId: string; slug: string }, userId: string): boolean =>
  course.instructorId === userId && course.slug !== PROGRAM_SLUG;
