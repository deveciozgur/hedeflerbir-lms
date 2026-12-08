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
 * Prisma `where` for the enrollments of current participants (active accounts with the STUDENT role):
 * who is notified about course news, who appears on rosters and in "enrolled" counts. Enrollments outlive a
 * suspension or a role change because they are history; those people are no longer in the class.
 */
export const participantEnrollmentWhere = { student: { isActive: true, role: "STUDENT" as const } };

export const ownsCourse = (course: { instructorId: string; slug: string }, userId: string): boolean =>
  course.instructorId === userId && course.slug !== PROGRAM_SLUG;
