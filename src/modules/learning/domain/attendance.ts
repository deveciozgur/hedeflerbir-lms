import { percentage } from "@/lib/stats";

export type AttendanceStatus = "PRESENT" | "ABSENT" | "EXCUSED";

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: "Katıldı",
  ABSENT: "Katılmadı",
  EXCUSED: "Mazeretli",
};

/** PRESENT roll calls out of those that count: excused absences are left out of the denominator. */
export interface AttendanceTally {
  present: number;
  counted: number;
}

export function attendanceTally(statuses: readonly AttendanceStatus[]): AttendanceTally {
  let present = 0;
  let counted = 0;
  for (const s of statuses) {
    if (s === "EXCUSED") continue;
    counted++;
    if (s === "PRESENT") present++;
  }
  return { present, counted };
}

/** Attendance rate in percent; null before the first roll call that counts. */
export const tallyRate = (t: AttendanceTally): number | null => percentage(t.present, t.counted);

export const attendanceRate = (statuses: readonly AttendanceStatus[]): number | null => tallyRate(attendanceTally(statuses));

export interface RollCallRecord {
  studentId: string;
  status: AttendanceStatus;
}

/** Most rows one roll call may send: well above a cohort, but a bound on one request's work. */
export const MAX_ROLL_CALL_RECORDS = 10_000;

/**
 * The rows a roll call has to write: students with no saved status yet, or whose status changed. Unchanged rows
 * are left out, so editing a few statuses sends a few rows whatever the cohort size; the first roll call sends
 * everyone. A student listed twice keeps the last status.
 */
export function rollCallChanges(saved: ReadonlyArray<RollCallRecord>, next: ReadonlyArray<RollCallRecord>): RollCallRecord[] {
  const current = new Map(saved.map((r) => [r.studentId, r.status]));
  const latest = new Map(next.map((r) => [r.studentId, r.status]));
  return [...latest].filter(([studentId, status]) => current.get(studentId) !== status).map(([studentId, status]) => ({ studentId, status }));
}
