import "server-only";
import { db } from "@/server/db";
import { announcedAppointmentWhere } from "@/modules/mentoring/application/appointment-scope";
import { fullName } from "@/lib/utils";
import { average, percentage } from "@/lib/stats";
import { gradedShares } from "@/modules/assignments/domain/submission-status";
import { attendanceRate } from "@/modules/learning/domain/attendance";
import { trainingCompletion } from "@/modules/learning/domain/trainings";
import {
  activeUsersPerWeek,
  mentoringCompletionRate,
  retentionRate,
  scoreDistribution,
  sumPerWeek,
  trailingWeeks,
  type ActivityEvent,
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
  const since = new Date(now.getTime() - WEEKS * 7 * DAY);
  const buckets = trailingWeeks(now, WEEKS);

  // Live-training programme only: the self-paced demo course is DRAFT and stays out of every report.
  const published = { status: { not: "DRAFT" } } as const;
  // Rates over participants (submissions, scores, progress) count active accounts, like the participant totals.
  const activeStudent = { student: { isActive: true } } as const;
  const [roleCounts, activeStudents, courseCount, submissions, attendances, mentors, courses] = await Promise.all([
    db.user.groupBy({ by: ["role"], where: { isActive: true }, _count: { _all: true } }),
    db.user.findMany({ where: { role: "STUDENT", isActive: true }, select: { id: true } }),
    db.course.count({ where: published }),
    db.submission.findMany({
      where: { assignment: { course: published }, ...activeStudent },
      select: { studentId: true, submittedAt: true, status: true, grade: true, assignment: { select: { maxScore: true } } },
    }),
    db.sessionAttendance.findMany({ where: { session: { course: published } }, select: { studentId: true, status: true, session: { select: { scheduleDate: true } } } }),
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
        enrollments: { select: { studentId: true } },
        sessions: { select: { attendances: { select: { studentId: true, status: true } } } },
        assignments: {
          select: { dueDate: true, maxScore: true, submissions: { where: activeStudent, select: { status: true, grade: true } } },
        },
      },
    }),
  ]);

  const countOf = (role: string) => roleCounts.find((r) => r.role === role)?._count._all ?? 0;
  const students = countOf("STUDENT");

  // Activity = what the programme records: assignment submissions and PRESENT roll calls.
  const events: ActivityEvent[] = [
    ...submissions.filter((s) => s.submittedAt > since).map((s) => ({ userId: s.studentId, at: s.submittedAt })),
    ...attendances
      .filter((a) => a.status === "PRESENT" && a.session.scheduleDate > since)
      .map((a) => ({ userId: a.studentId, at: a.session.scheduleDate })),
  ];
  const presentPoints = attendances.filter((a) => a.status === "PRESENT").map((a) => ({ at: a.session.scheduleDate, value: 1 }));
  const weeklyPresent = sumPerWeek(presentPoints, buckets);

  // Same rule as the participant dashboard: PRESENT / trainings in the participant's enrolled courses.
  const activeIds = new Set(activeStudents.map((u) => u.id));
  const progressByStudent = new Map<string, { present: number; total: number }>();
  for (const c of courses) {
    const present = new Map<string, number>();
    for (const s of c.sessions) for (const a of s.attendances) if (a.status === "PRESENT") present.set(a.studentId, (present.get(a.studentId) ?? 0) + 1);
    for (const e of c.enrollments) {
      if (!activeIds.has(e.studentId)) continue;
      const row = progressByStudent.get(e.studentId) ?? { present: 0, total: 0 };
      row.present += present.get(e.studentId) ?? 0;
      row.total += c.sessions.length;
      progressByStudent.set(e.studentId, row);
    }
  }
  const progressValues = [...progressByStudent.values()].filter((r) => r.total > 0).map((r) => trainingCompletion(r.present, r.total));

  const gradedPercentages = gradedShares(submissions.map((s) => ({ ...s, maxScore: s.assignment.maxScore })));

  // Submission rate only counts assignments whose deadline has passed.
  const dueSlots = courses.reduce(
    (acc, c) => {
      for (const a of c.assignments) {
        if (a.dueDate > now) continue;
        acc.expected += c._count.enrollments;
        acc.submitted += a.submissions.length;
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
    retention: retentionRate(events, activeIds, new Date(now.getTime() - RETENTION_WINDOW_DAYS * DAY)),
    attendance: attendanceRate(attendances.map((a) => a.status)),
    submissionRate: percentage(dueSlots.submitted, dueSlots.expected),
    averageScore: average(gradedPercentages),
    mentoringCompletion: mentoringCompletionRate(mentoringTotals),
    programProgress: average(progressValues),
    presentThisWeek: weeklyPresent.at(-1) ?? 0,
    weeklyPresent: weeklyPresent.map((value, i) => ({ label: formatShortDate(buckets[i]!.end), value })),
    weeklyActive: activeUsersPerWeek(events, buckets).map((value, i) => ({ label: formatShortDate(buckets[i]!.end), value })),
    scoreBands: scoreDistribution(gradedPercentages),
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
      const submittedCount = pastAssignments.reduce((sum, a) => sum + a.submissions.length, 0);
      const courseGraded = c.assignments.flatMap((a) => gradedShares(a.submissions.map((s) => ({ ...s, maxScore: a.maxScore }))));
      return {
        id: c.id,
        title: c.title,
        enrolled: c._count.enrollments,
        trainings: c.sessions.length,
        attendance: attendanceRate(c.sessions.flatMap((s) => s.attendances.map((a) => a.status))),
        submissionRate: percentage(submittedCount, pastAssignments.length * c._count.enrollments),
        averageScore: average(courseGraded),
      };
    }),
  };
}
