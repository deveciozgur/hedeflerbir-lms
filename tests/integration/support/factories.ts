import bcrypt from "bcryptjs";
import type { Role } from "@prisma/client";
import { db } from "@/server/db";
import { PROGRAM_SLUG } from "@/modules/learning/domain/program";

let counter = 0;
const next = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

/** Known password of every factory user; hashed at cost 4 so the suite stays fast (production uses 12). */
export const TEST_PASSWORD = "Test-Password-123";
const testHash = bcrypt.hashSync(TEST_PASSWORD, 4);

export async function createUser(options: { role?: Role; isActive?: boolean; teamId?: string; email?: string; withPassword?: boolean } = {}) {
  const id = next();
  return db.user.create({
    data: {
      name: "Test",
      surname: `Kişi ${id}`,
      email: options.email ?? `user-${id}@example.com`,
      role: options.role ?? "STUDENT",
      isActive: options.isActive ?? true,
      teamId: options.teamId,
      passwordHash: options.withPassword === false ? null : testHash,
      profile: { create: {} },
    },
  });
}

/** The live-training programme course (or another course) with `students` enrolled. */
export async function createCourse(options: { instructorId: string; students?: string[]; program?: boolean }) {
  const id = next();
  return db.course.create({
    data: {
      slug: options.program ? PROGRAM_SLUG : `kurs-${id}`,
      title: `Kurs ${id}`,
      description: "Test",
      instructorId: options.instructorId,
      status: "PUBLISHED",
      enrollments: { create: (options.students ?? []).map((studentId) => ({ studentId })) },
    },
  });
}

export async function createTraining(options: { courseId: string; instructorId?: string; badgeCode?: string | null; startsInMinutes?: number }) {
  return db.courseSession.create({
    data: {
      courseId: options.courseId,
      order: counter++,
      title: `Eğitim ${next()}`,
      scheduleDate: new Date(Date.now() + (options.startsInMinutes ?? -60) * 60_000),
      instructorId: options.instructorId,
      badgeCode: options.badgeCode ?? null,
    },
  });
}

/** A team with `members` (the first one is the representative). */
export async function createTeam(memberCount: number) {
  const team = await db.team.create({ data: { name: `Takım ${next()}` } });
  const members = [];
  for (let i = 0; i < memberCount; i++) members.push(await createUser({ teamId: team.id }));
  if (members[0]) await db.team.update({ where: { id: team.id }, data: { representativeId: members[0].id } });
  return { team, members };
}

/** An appointment in the given state, on a slot `startsInMinutes` from now (negative: in the past). */
export async function createAppointment(options: {
  mentorId: string;
  teamId: string;
  studentId: string;
  status: "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
  startsInMinutes: number;
}) {
  const startTime = new Date(Date.now() + options.startsInMinutes * 60_000);
  const slot = await db.mentorSlot.create({
    data: { mentorId: options.mentorId, startTime, endTime: new Date(startTime.getTime() + 45 * 60_000), isBooked: true, adHoc: true },
  });
  return db.appointment.create({
    data: { slotId: slot.id, mentorId: options.mentorId, teamId: options.teamId, studentId: options.studentId, status: options.status },
  });
}
