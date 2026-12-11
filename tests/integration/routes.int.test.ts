import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { getStorage } from "@/server/storage";
import { GET as downloadSubmission } from "@/app/api/files/submissions/[submissionId]/route";
import { GET as appointmentIcs } from "@/app/api/calendar/appointment/[appointmentId]/route";
import { createAppointment, createCourse, createTeam, createTraining, createUser } from "./support/factories";
import { signInAs } from "./support/session";

const params = <K extends string>(key: K, value: string) => ({ params: Promise.resolve({ [key]: value } as Record<K, string>) });

async function submissionSetup() {
  const owner = await createUser({ role: "INSTRUCTOR" });
  const trainer = await createUser({ role: "INSTRUCTOR" });
  const student = await createUser();
  const classmate = await createUser();
  const course = await createCourse({ instructorId: owner.id, students: [student.id, classmate.id] });
  const training = await createTraining({ courseId: course.id, instructorId: trainer.id });
  const assignment = await db.assignment.create({
    data: { courseId: course.id, sessionId: training.id, title: "Ödev", description: "Test", dueDate: new Date(Date.now() + 86_400_000) },
  });
  const key = `submissions/${assignment.id}/${student.id}/rapor.pdf`;
  await getStorage().put(key, new TextEncoder().encode("%PDF-1.4 test"), "application/pdf");
  const submission = await db.submission.create({ data: { assignmentId: assignment.id, studentId: student.id, fileUrl: key, fileName: "rapor.pdf" } });
  return { owner, trainer, student, classmate, submission };
}

describe("GET /api/files/submissions/[submissionId]", () => {
  const get = (id: string, query = "") => downloadSubmission(new Request(`http://localhost/api/files/submissions/${id}${query}`), params("submissionId", id));

  it("401 without a session, 404 for an id that can't be a record", async () => {
    const { submission, student } = await submissionSetup();
    signInAs(null);
    expect((await get(submission.id)).status).toBe(401);
    signInAs(student);
    expect((await get("../../etc/passwd")).status).toBe(404);
  });

  it("serves the file to its student, the course owner, the training's instructor and admins", async () => {
    const { owner, trainer, student, submission } = await submissionSetup();
    const admin = await createUser({ role: "ADMIN" });
    for (const viewer of [student, owner, trainer, admin]) {
      signInAs(viewer);
      const response = await get(submission.id);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-disposition")).toContain("attachment");
      expect(await response.text()).toBe("%PDF-1.4 test");
    }
    signInAs(owner);
    expect((await get(submission.id, "?inline=1")).headers.get("content-type")).toBe("application/pdf");
  });

  it("answers 404, not 403, to a classmate or an unrelated instructor", async () => {
    const { classmate, submission } = await submissionSetup();
    const stranger = await createUser({ role: "INSTRUCTOR" });
    for (const viewer of [classmate, stranger]) {
      signInAs(viewer);
      expect((await get(submission.id)).status).toBe(404);
    }
  });
});

describe("GET /api/calendar/appointment/[appointmentId]", () => {
  const get = (id: string) => appointmentIcs(new Request(`http://localhost/api/calendar/appointment/${id}`), params("appointmentId", id));

  it("gives an approved session's .ics to the mentor and every team member, nobody else", async () => {
    const mentor = await createUser({ role: "MENTOR" });
    const { team, members } = await createTeam(2);
    const outsider = await createUser();
    const confirmed = await createAppointment({ mentorId: mentor.id, teamId: team.id, studentId: members[0]!.id, status: "CONFIRMED", startsInMinutes: 24 * 60 });

    for (const viewer of [mentor, ...members]) {
      signInAs(viewer);
      const response = await get(confirmed.id);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/calendar");
      expect(await response.text()).toContain("BEGIN:VEVENT");
    }
    signInAs(outsider);
    expect((await get(confirmed.id)).status).toBe(404);
  });

  it("never serves a PENDING session, even to its own team", async () => {
    const mentor = await createUser({ role: "MENTOR" });
    const { team, members } = await createTeam(1);
    const pending = await createAppointment({ mentorId: mentor.id, teamId: team.id, studentId: members[0]!.id, status: "PENDING", startsInMinutes: 24 * 60 });
    for (const viewer of [mentor, members[0]!]) {
      signInAs(viewer);
      expect((await get(pending.id)).status).toBe(404);
    }
  });
});
