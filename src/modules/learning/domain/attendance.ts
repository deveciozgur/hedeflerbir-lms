export type AttendanceStatus = "PRESENT" | "ABSENT" | "EXCUSED";

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: "Katıldı",
  ABSENT: "Katılmadı",
  EXCUSED: "Mazeretli",
};

/** Excused absences are left out of the denominator. Returns null when nothing has been recorded yet. */
export function attendanceRate(statuses: readonly AttendanceStatus[]): number | null {
  const counted = statuses.filter((s) => s !== "EXCUSED");
  if (counted.length === 0) return null;
  return Math.round((counted.filter((s) => s === "PRESENT").length / counted.length) * 100);
}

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
