import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { announcedAppointmentWhere } from "@/modules/mentoring/application/appointment-scope";
import { fullName } from "@/lib/utils";
import { percentage } from "@/lib/stats";
import { tallyRate, type AttendanceTally } from "@/modules/learning/domain/attendance";
import { trainingCompletion } from "@/modules/learning/domain/trainings";
import {
  gradedShareCounts,
  mentoringCompletionRate,
  sumPerWeek,
  trailingWeeks,
  weightedAverage,
  weightedScoreDistribution,
  type CountedValue,
} from "../domain/analytics";
import { formatShortDate } from "@/lib/format";

const WEEKS = 8;
const RETENTION_WINDOW_DAYS = 14;
const DAY = 86_400_000;

export interface AdminAnalytics {
  totals: { students: number; instructors: number; mentors: number; courses: number };
  retention: number | null;
  attendance: number | null;
  submissionRate: number | null;
  averageScore: number | null;
  mentoringCompletion: number | null;
  /** Average programme progress of active participants (PRESENT / trainings in their enrolled courses). */
  programProgress: number | null;
  presentThisWeek: number;
  weeklyActive: Array<{ label: string; value: number }>;
  /** PRESENT roll-call entries per week (live-training attendance). */
  weeklyPresent: Array<{ label: string; value: number }>;
  scoreBands: Array<{ label: string; value: number }>;
  mentors: Array<{ id: string; name: string; completed: number; cancelled: number; upcoming: number; completion: number | null }>;
  courses: Array<{
    id: string;
    title: string;
    enrolled: number;
    trainings: number;
    attendance: number | null;
    submissionRate: number | null;
    averageScore: number | null;
  }>;
}

export async function getAdminAnalytics(): Promise<AdminAnalytics> {
  const now = new Date();
  const retentionSince = new Date(now.getTime() - RETENTION_WINDOW_DAYS * DAY);
  const buckets = trailingWeeks(now, WEEKS);

  // Every figure is aggregated in the database (counts, group-bys, one SQL roll-up for programme progress), so the
  // page reads a few rows per course, assignment, training and mentor however many participants there are.
  // Live-training programme only: the self-paced demo course is DRAFT and stays out of every report.
  const published = { status: { not: "DRAFT" } } as const;
  // Rates over participants (submissions, scores, progress) count active accounts, like the participant totals.
  const activeStudent = { student: { isActive: true } } as const;
  const submittedIn = (at: Prisma.DateTimeFilter): Prisma.SubmissionListRelationFilter => ({ some: { submittedAt: at, assignment: { course: published } } });
  const presentIn = (at: Prisma.DateTimeFilter): Prisma.SessionAttendanceListRelationFilter => ({
    some: { status: "PRESENT", session: { scheduleDate: at, course: published } },
  });

  const [roleCounts, courseCount, retained, weeklyActive, attendanceCounts, gradedGroups, progressGroups, mentors, courses] = await Promise.all([
    db.user.groupBy({ by: ["role"], where: { isActive: true }, _count: { _all: true } }),
    db.course.count({ where: published }),
    // Activity = what the programme records: assignment submissions (active accounts) and PRESENT roll calls.
    db.user.count({
      where: { role: "STUDENT", isActive: true, OR: [{ submissions: submittedIn({ gt: retentionSince }) }, { attendances: presentIn({ gt: retentionSince }) }] },
    }),
    Promise.all(
      buckets.map((b) => {
        const at = { gt: b.start, lte: b.end };
        return db.user.count({ where: { OR: [{ isActive: true, submissions: submittedIn(at) }, { attendances: presentIn(at) }] } });
      }),
    ),
    db.sessionAttendance.groupBy({ by: ["sessionId", "status"], where: { session: { course: published } }, _count: { _all: true } }),
    db.submission.groupBy({
      by: ["assignmentId", "grade"],
      where: { status: "GRADED", grade: { not: null }, assignment: { course: published }, ...activeStudent },
      _count: { _all: true },
    }),
    // Same rule as the participant dashboard: PRESENT / trainings in the participant's enrolled courses, per active
    // participant; grouped by (present, total) so only the distinct pairs come back.
    db.$queryRaw<Array<{ present: number; total: number; students: number }>>`
      WITH enrolled AS (
        SELECT e."studentId", e."courseId"
        FROM "Enrollment" e
        JOIN "Course" c ON c."id" = e."courseId" AND c."status" <> 'DRAFT'
        JOIN "User" u ON u."id" = e."studentId" AND u."role" = 'STUDENT' AND u."isActive"
      ),
      trainings AS (
        SELECT s."courseId", COUNT(*)::int AS n FROM "CourseSession" s GROUP BY s."courseId"
      ),
      present AS (
        SELECT a."studentId", s."courseId", COUNT(*)::int AS n
        FROM "SessionAttendance" a
        JOIN "CourseSession" s ON s."id" = a."sessionId"
        WHERE a."status" = 'PRESENT'
        GROUP BY a."studentId", s."courseId"
      ),
      per_student AS (
        SELECT en."studentId", SUM(COALESCE(t.n, 0))::int AS total, SUM(COALESCE(p.n, 0))::int AS present
        FROM enrolled en
        LEFT JOIN trainings t ON t."courseId" = en."courseId"
        LEFT JOIN present p ON p."studentId" = en."studentId" AND p."courseId" = en."courseId"
        GROUP BY en."studentId"
      )
      SELECT present, total, COUNT(*)::int AS students FROM per_student WHERE total > 0 GROUP BY present, total`,
    db.user.findMany({
      where: { role: "MENTOR" },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        surname: true,
        appointmentsAsMentor: { where: announcedAppointmentWhere, select: { status: true, slot: { select: { startTime: true, endTime: true } } } },
      },
    }),
    db.course.findMany({
      where: published,
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        _count: { select: { enrollments: { where: activeStudent } } },
        sessions: { select: { id: true, scheduleDate: true } },
        assignments: { select: { id: true, dueDate: true, maxScore: true, _count: { select: { submissions: { where: activeStudent } } } } },
      },
    }),
  ]);

  const countOf = (role: string) => roleCounts.find((r) => r.role === role)?._count._all ?? 0;
  const students = countOf("STUDENT");

  // Roll calls per training and status; EXCUSED stays out of the rate (attendanceTally).
  const tallyBySession = new Map<string, AttendanceTally>();
  for (const row of attendanceCounts) {
    if (row.status === "EXCUSED") continue;
    const tally = tallyBySession.get(row.sessionId) ?? { present: 0, counted: 0 };
    tally.counted += row._count._all;
    if (row.status === "PRESENT") tally.present += row._count._all;
    tallyBySession.set(row.sessionId, tally);
  }
  const sumTallies = (tallies: Iterable<AttendanceTally | undefined>) => {
    const sum = { present: 0, counted: 0 };
    for (const t of tallies) {
      if (!t) continue;
      sum.present += t.present;
      sum.counted += t.counted;
    }
    return sum;
  };

  const presentPoints = courses.flatMap((c) => c.sessions.map((s) => ({ at: s.scheduleDate, value: tallyBySession.get(s.id)?.present ?? 0 })));
  const weeklyPresent = sumPerWeek(presentPoints, buckets);

  const progress = weightedAverage(progressGroups.map((g) => ({ value: trainingCompletion(g.present, g.total), count: g.students })));

  // Graded submissions as score shares, per assignment (gradedShares: zero maxScore skipped).
  const assignmentInfo = new Map(courses.flatMap((c) => c.assignments.map((a) => [a.id, { courseId: c.id, maxScore: a.maxScore }] as const)));
  const sharesByCourse = new Map<string, CountedValue[]>();
  for (const g of gradedGroups) {
    const info = assignmentInfo.get(g.assignmentId);
    if (!info || g.grade === null) continue;
    const shares = gradedShareCounts([{ grade: g.grade, maxScore: info.maxScore, count: g._count._all }]);
    sharesByCourse.set(info.courseId, [...(sharesByCourse.get(info.courseId) ?? []), ...shares]);
  }
  const allShares = [...sharesByCourse.values()].flat();

  // Submission rate only counts assignments whose deadline has passed.
  const dueSlots = courses.reduce(
    (acc, c) => {
      for (const a of c.assignments) {
        if (a.dueDate > now) continue;
        acc.expected += c._count.enrollments;
        acc.submitted += a._count.submissions;
      }
      return acc;
    },
    { expected: 0, submitted: 0 },
  );

  const mentorRows = mentors.map((m) => {
    const tally = { completed: 0, cancelled: 0, unmarked: 0 };
    let upcoming = 0;
    for (const a of m.appointmentsAsMentor) {
      if (a.status === "COMPLETED") tally.completed++;
      else if (a.status === "CANCELLED") tally.cancelled++;
      else if (a.slot.endTime <= now) tally.unmarked++;
      else upcoming++;
    }
    return { id: m.id, name: fullName(m), ...tally, upcoming, completion: mentoringCompletionRate(tally) };
  });
  const mentoringTotals = mentorRows.reduce(
    (acc, m) => ({ completed: acc.completed + m.completed, cancelled: acc.cancelled + m.cancelled, unmarked: acc.unmarked + m.unmarked }),
    { completed: 0, cancelled: 0, unmarked: 0 },
  );

  return {
    totals: { students, instructors: countOf("INSTRUCTOR"), mentors: countOf("MENTOR"), courses: courseCount },
    retention: percentage(retained, students),
    attendance: tallyRate(sumTallies(tallyBySession.values())),
    submissionRate: percentage(dueSlots.submitted, dueSlots.expected),
    averageScore: weightedAverage(allShares),
    mentoringCompletion: mentoringCompletionRate(mentoringTotals),
    programProgress: progress,
    presentThisWeek: weeklyPresent.at(-1) ?? 0,
    weeklyPresent: weeklyPresent.map((value, i) => ({ label: formatShortDate(buckets[i]!.end), value })),
    weeklyActive: weeklyActive.map((value, i) => ({ label: formatShortDate(buckets[i]!.end), value })),
    scoreBands: weightedScoreDistribution(allShares),
    mentors: mentorRows.map((m) => ({
      id: m.id,
      name: m.name,
      completed: m.completed,
      cancelled: m.cancelled,
      upcoming: m.upcoming,
      completion: m.completion,
    })),
    courses: courses.map((c) => {
      const pastAssignments = c.assignments.filter((a) => a.dueDate <= now);
      const submittedCount = pastAssignments.reduce((sum, a) => sum + a._count.submissions, 0);
      return {
        id: c.id,
        title: c.title,
        enrolled: c._count.enrollments,
        trainings: c.sessions.length,
        attendance: tallyRate(sumTallies(c.sessions.map((s) => tallyBySession.get(s.id)))),
        submissionRate: percentage(submittedCount, pastAssignments.length * c._count.enrollments),
        averageScore: weightedAverage(sharesByCourse.get(c.id) ?? []),
      };
    }),
  };
}
