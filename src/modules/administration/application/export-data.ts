import "server-only";
import { db } from "@/server/db";
import { announcedAppointmentWhere } from "@/modules/mentoring/application/appointment-scope";
import { fullName, splitTags } from "@/lib/utils";
import { ROLE_LABELS } from "@/modules/identity/domain/role";
import { APPOINTMENT_STATUS_LABELS } from "@/modules/mentoring/domain/appointment-policy";
import { attendanceRate } from "@/modules/learning/domain/attendance";
import { average, percentage } from "@/lib/stats";
import { gradedShares } from "@/modules/assignments/domain/submission-status";
import { DATASETS, type DatasetId, type ExportFilters, type ExportTable } from "../domain/export-datasets";
import { formatFullDate } from "@/lib/format";

type Rows = ExportTable["rows"];

/** Live-training programme only: the self-paced demo course is DRAFT and stays out of every export. */
const published = { status: { not: "DRAFT" } } as const;
const accountLabel = (isActive: boolean) => (isActive ? "Aktif" : "Askıda");

/** Rates over participants (submissions, scores) count active accounts, like the admin reports. */
const activeStudent = { student: { isActive: true } } as const;

const dateRange = (f: ExportFilters) =>
  f.from || f.until ? { ...(f.from ? { gte: f.from } : {}), ...(f.until ? { lt: f.until } : {}) } : undefined;

async function participantRows(f: ExportFilters): Promise<Rows> {
  const inCourse = f.courseId ? { courseId: f.courseId } : {};
  const sessionScope = { session: { course: published, ...inCourse } };
  const assignmentScope = { assignment: { course: published, ...inCourse } };

  const students = await db.user.findMany({
    where: { role: "STUDENT", erasedAt: null, ...(f.courseId ? { enrollments: { some: inCourse } } : {}) },
    orderBy: [{ name: "asc" }, { surname: "asc" }],
    select: {
      name: true,
      surname: true,
      email: true,
      team: { select: { name: true } },
      attendances: { where: sessionScope, select: { status: true } },
      submissions: { where: assignmentScope, select: { status: true, grade: true, assignment: { select: { maxScore: true } } } },
      _count: { select: { badges: true } },
      // Every completed team session the student took part in, not only those where they were the contact.
      mentoringAttendances: { where: { appointment: { status: "COMPLETED" } }, select: { appointmentId: true } },
    },
  });

  return students.map((s) => ({
    name: fullName(s),
    email: s.email,
    team: s.team?.name ?? null,
    present: s.attendances.filter((a) => a.status === "PRESENT").length,
    attendanceRate: attendanceRate(s.attendances.map((a) => a.status)),
    submitted: s.submissions.length,
    averageScore: average(gradedShares(s.submissions.map((x) => ({ ...x, maxScore: x.assignment.maxScore })))),
    mentorSessions: s.mentoringAttendances.length,
    badges: s._count.badges,
  }));
}

async function demographicRows(f: ExportFilters): Promise<Rows> {
  const students = await db.user.findMany({
    where: { role: "STUDENT", erasedAt: null, ...(f.courseId ? { enrollments: { some: { courseId: f.courseId } } } : {}) },
    orderBy: [{ name: "asc" }, { surname: "asc" }],
    select: {
      name: true,
      surname: true,
      email: true,
      isActive: true,
      profile: { select: { school: true, department: true, city: true } },
      team: { select: { name: true } },
      representedTeam: { select: { id: true } },
    },
  });

  return students.map((s) => ({
    name: fullName(s),
    email: s.email,
    school: s.profile?.school ?? null,
    department: s.profile?.department ?? null,
    city: s.profile?.city ?? null,
    team: s.team?.name ?? null,
    representative: s.representedTeam ? "Evet" : "Hayır",
    status: accountLabel(s.isActive),
  }));
}

async function expertiseRows(f: ExportFilters): Promise<Rows> {
  const experts = await db.user.findMany({
    where: { role: { in: ["INSTRUCTOR", "MENTOR"] } },
    orderBy: [{ role: "asc" }, { name: "asc" }, { surname: "asc" }],
    select: {
      name: true,
      surname: true,
      email: true,
      role: true,
      isActive: true,
      profile: { select: { title: true, expertiseArea: true } },
      _count: {
        select: {
          taughtSessions: { where: { course: { ...published, ...(f.courseId ? { id: f.courseId } : {}) } } },
          appointmentsAsMentor: { where: { status: "COMPLETED" } },
        },
      },
    },
  });

  return experts.map((e) => ({
    name: fullName(e),
    email: e.email,
    role: ROLE_LABELS[e.role],
    title: e.profile?.title ?? null,
    expertise: splitTags(e.profile?.expertiseArea).join(", ") || null,
    trainings: e._count.taughtSessions,
    sessions: e._count.appointmentsAsMentor,
    status: accountLabel(e.isActive),
  }));
}

async function assignmentRows(f: ExportFilters): Promise<Rows> {
  const assignments = await db.assignment.findMany({
    where: { course: published, ...(f.courseId ? { courseId: f.courseId } : {}), ...(dateRange(f) ? { dueDate: dateRange(f) } : {}) },
    orderBy: [{ course: { title: "asc" } }, { dueDate: "asc" }],
    select: {
      title: true,
      dueDate: true,
      maxScore: true,
      course: { select: { title: true, _count: { select: { enrollments: { where: activeStudent } } } } },
      submissions: { where: activeStudent, select: { status: true, grade: true } },
    },
  });

  return assignments.map((a) => {
    const graded = gradedShares(a.submissions.map((s) => ({ ...s, maxScore: a.maxScore })));
    return {
      course: a.course.title,
      title: a.title,
      dueDate: a.dueDate,
      enrolled: a.course._count.enrollments,
      submitted: a.submissions.length,
      submissionRate: percentage(a.submissions.length, a.course._count.enrollments),
      graded: graded.length,
      returned: a.submissions.filter((s) => s.status === "RETURNED").length,
      averageScore: average(graded),
    };
  });
}

async function attendanceRows(f: ExportFilters): Promise<Rows> {
  const now = new Date();
  const range = dateRange(f);
  const sessions = await db.courseSession.findMany({
    where: {
      course: published,
      ...(f.courseId ? { courseId: f.courseId } : {}),
      scheduleDate: { lte: now, ...(range ?? {}) },
    },
    orderBy: [{ scheduleDate: "asc" }],
    select: { title: true, scheduleDate: true, course: { select: { title: true } }, attendances: { select: { status: true } } },
  });

  return sessions.map((s) => {
    const count = (status: string) => s.attendances.filter((a) => a.status === status).length;
    return {
      course: s.course.title,
      session: s.title,
      date: s.scheduleDate,
      present: count("PRESENT"),
      absent: count("ABSENT"),
      excused: count("EXCUSED"),
      rate: attendanceRate(s.attendances.map((a) => a.status)),
    };
  });
}

async function mentoringRows(f: ExportFilters): Promise<Rows> {
  const range = dateRange(f);
  const appointments = await db.appointment.findMany({
    where: {
      ...announcedAppointmentWhere,
      ...(range ? { slot: { startTime: range } } : {}),
      ...(f.courseId ? { student: { enrollments: { some: { courseId: f.courseId } } } } : {}),
    },
    orderBy: { slot: { startTime: "desc" } },
    select: {
      status: true,
      slot: { select: { startTime: true, endTime: true } },
      mentor: { select: { name: true, surname: true } },
      student: { select: { name: true, surname: true } },
      team: { select: { name: true } },
      // Written when the session is completed (contact + the team's active members).
      _count: { select: { attendees: true } },
    },
  });

  return appointments.map((a) => ({
    mentor: fullName(a.mentor),
    team: a.team?.name ?? null,
    contact: fullName(a.student),
    start: a.slot.startTime,
    duration: Math.round((a.slot.endTime.getTime() - a.slot.startTime.getTime()) / 60_000),
    attendees: a.status === "COMPLETED" ? a._count.attendees : null,
    status: APPOINTMENT_STATUS_LABELS[a.status],
  }));
}

const BUILDERS: Record<DatasetId, (f: ExportFilters) => Promise<Rows>> = {
  participants: participantRows,
  demographics: demographicRows,
  attendance: attendanceRows,
  assignments: assignmentRows,
  mentoring: mentoringRows,
  expertise: expertiseRows,
};

export async function buildExportTable(dataset: DatasetId, filters: ExportFilters): Promise<ExportTable> {
  const definition = DATASETS[dataset];
  const [rows, course] = await Promise.all([
    BUILDERS[dataset](filters),
    filters.courseId ? db.course.findUnique({ where: { id: filters.courseId }, select: { title: true } }) : null,
  ]);

  const scope = [
    course ? `Program: ${course.title}` : "Tüm programlar",
    definition.usesDateRange && filters.from ? `Başlangıç: ${formatFullDate(filters.from)}` : null,
    definition.usesDateRange && filters.until ? `Bitiş: ${formatFullDate(new Date(filters.until.getTime() - 1))}` : null,
    `${rows.length} kayıt`,
  ].filter(Boolean);

  return { title: definition.label, subtitle: scope.join(" · "), columns: definition.columns, rows };
}
