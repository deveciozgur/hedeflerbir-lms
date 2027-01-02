import JSZip from "jszip";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { getStorage } from "@/server/storage";
import { GET as downloadPersonData } from "@/app/api/admin/participants/[userId]/data/route";
import { GET as downloadSubmission } from "@/app/api/files/submissions/[submissionId]/route";
import { erasePersonDataAction } from "@/modules/administration/application/person-data.actions";
import { resetUserPasswordAction, setUserActiveAction } from "@/modules/administration/application/user-admin.actions";
import { listUsers } from "@/modules/administration/application/user-admin.queries";
import { listParticipantsForAdmin } from "@/modules/people/application/people.queries";
import { createAppointment, createCourse, createTeam, createTraining, createUser } from "./support/factories";
import { authorize, signInAs } from "./support/session";

type User = Awaited<ReturnType<typeof createUser>>;
let admin: User, instructor: User, mentor: User;

const download = (userId: string) => downloadPersonData(new Request("http://localhost/x"), { params: Promise.resolve({ userId }) });
const exists = (key: string) => getStorage().read(key).then(() => true, () => false);

/** A participant with a trace in every table that holds personal data, under a name and texts found nowhere else. */
async function personWithHistory(tag: string) {
  const name = `Gizem${tag}`, surname = `Özdemir${tag}`, email = `gizem-${tag}@example.com`, secret = `SIR-${tag}`;
  const { team, members } = await createTeam(1);
  const id = members[0]!.id;
  const avatar = `avatars/${id}/1.png`, graded = `submissions/${tag}/g.pdf`, open = `submissions/${tag}/o.pdf`;
  await Promise.all([avatar, graded, open].map((key) => getStorage().put(key, new TextEncoder().encode(`dosya ${key}`), "application/octet-stream")));
  await db.user.update({
    where: { id },
    data: { name, surname, email, avatarUrl: `/api/files/${avatar}`, profile: { update: { bio: secret, school: `Okul ${secret}`, city: "İzmir", socialLinks: { linkedin: `https://x/${secret}` } } } },
  });
  const course = await createCourse({ instructorId: instructor.id, students: [id] });
  const training = await createTraining({ courseId: course.id, instructorId: instructor.id });
  await db.sessionAttendance.create({ data: { sessionId: training.id, studentId: id, status: "PRESENT" } });
  const assignment = (title: string) => db.assignment.create({ data: { courseId: course.id, sessionId: training.id, title, description: "Açıklama", dueDate: new Date() } });
  const gradedSubmission = await db.submission.create({
    data: {
      assignmentId: (await assignment("Notlu")).id, studentId: id, fileUrl: graded, fileName: `${secret}.pdf`, note: secret, grade: 80, feedback: secret, status: "GRADED",
      reviews: { create: { reviewerId: instructor.id, decision: "GRADED", score: 80, comment: `${secret} yorumu` } },
    },
  });
  await db.submission.create({ data: { assignmentId: (await assignment("Notsuz")).id, studentId: id, fileUrl: open, fileName: "o.pdf", note: secret } });

  const thread = await db.message.create({ data: { senderId: id, receiverId: mentor.id, subject: `Konu ${secret}`, content: secret } });
  const reply = await db.message.create({ data: { senderId: mentor.id, receiverId: id, parentId: thread.id, subject: `Konu ${secret}`, content: "Mentorun yanıtı" } });
  await db.supportTicket.create({ data: { requesterId: id, subject: `Destek ${secret}`, content: secret } });
  await db.notification.createMany({
    data: [
      { userId: id, type: "SYSTEM", title: secret },
      { userId: mentor.id, type: "NEW_MESSAGE", title: `Yeni mesaj: Konu ${secret}`, body: secret, href: `/mentor/messages/${thread.id}` },
      { userId: admin.id, type: "SYSTEM", title: `Yeni destek talebi: Destek ${secret}`, body: secret, href: "/admin/support" },
      { userId: mentor.id, type: "APPOINTMENT_BOOKED", title: `Yeni mentorluk seansı: ${name} ${surname}`, href: "/mentor/appointments" },
      { userId: mentor.id, type: "SYSTEM", title: "Başka bir bildirim" },
    ],
  });
  await db.certificate.create({ data: { userId: id, courseId: course.id, verificationCode: `KOD-${tag}` } });
  const session = await createAppointment({ mentorId: mentor.id, teamId: team.id, studentId: id, status: "COMPLETED", startsInMinutes: -600 });
  await db.appointmentAttendee.create({ data: { appointmentId: session.id, userId: id } });
  await db.auditLog.createMany({
    data: [
      { action: "auth.login_success", actorId: id, actorEmail: email, metadata: { portal: "student" } },
      { action: "auth.login_failed", actorEmail: email.toUpperCase(), metadata: {} },
      { action: "user.created", actorId: admin.id, targetType: "user", targetId: id, metadata: { email, role: "STUDENT" } },
      { action: "user.invite_email_failed", metadata: { email, reason: "x" } },
    ],
  });
  return { id, name, surname, email, secret, team, training, gradedSubmission, reply, files: [avatar, graded, open] };
}

/** Every text column of every table, as one string. */
async function wholeDatabase(): Promise<string> {
  const tables = await db.$queryRaw<Array<{ tablename: string }>>`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  let all = "";
  for (const { tablename } of tables) {
    const rows = await db.$queryRawUnsafe<Array<{ r: string }>>(`SELECT t::text AS r FROM "${tablename}" t`);
    all += rows.map((r) => r.r).join("\n");
  }
  return all;
}

beforeAll(async () => {
  admin = await createUser({ role: "ADMIN" });
  instructor = await createUser({ role: "INSTRUCTOR" });
  mentor = await createUser({ role: "MENTOR" });
});

describe("downloading a participant's data", () => {
  it("is for admins only, and only for existing participants", async () => {
    const person = await createUser();
    signInAs(null);
    expect((await download(person.id)).status).toBe(401);
    for (const user of [person, instructor, mentor]) {
      signInAs(user);
      expect((await download(person.id)).status).toBe(403);
    }
    signInAs(admin);
    expect((await download("../x")).status).toBe(404);
    expect((await download(mentor.id)).status).toBe(404);
  });

  it("returns a valid ZIP with their records and files, without other people's messages", async () => {
    const person = await personWithHistory("indir");
    await getStorage().delete(person.files[2]!); // an upload lost on the server
    signInAs(admin);
    const response = await download(person.id);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-disposition")).not.toContain(person.name);

    const zip = await JSZip.loadAsync(await response.arrayBuffer(), { checkCRC32: true });
    const names = Object.keys(zip.files);
    expect(names).toEqual(expect.arrayContaining(["kisisel-veriler.txt", "kisisel-veriler.json", "dosyalar/01-profil-fotografi.png", `dosyalar/02-${person.secret}.pdf`, "eksik-dosyalar.txt"]));
    expect(await zip.file("eksik-dosyalar.txt")!.async("string")).toContain("o.pdf");
    expect(await zip.file(`dosyalar/02-${person.secret}.pdf`)!.async("string")).toBe(`dosya ${person.files[1]}`);

    const text = await zip.file("kisisel-veriler.txt")!.async("string");
    for (const part of [person.email, person.secret, "80 / 100", "Katıldı", "KOD-indir", "Giriş"]) expect(text.toLocaleLowerCase("tr")).toContain(part.toLocaleLowerCase("tr"));
    expect(text).not.toContain("Mentorun yanıtı");
    expect(await db.auditLog.count({ where: { action: "user.data_downloaded", actorId: admin.id, targetId: person.id } })).toBe(1);
  });
});

describe("erasing a participant's data", () => {
  it("refuses an active account, a wrong name, an open session, other roles and non-admins", async () => {
    const person = await personWithHistory("red");
    const fullName = `${person.name} ${person.surname}`;
    signInAs(admin);
    expect(await erasePersonDataAction(person.id, fullName)).toMatchObject({ ok: false });
    await db.user.update({ where: { id: person.id }, data: { isActive: false } });
    expect(await erasePersonDataAction(person.id, person.name)).toMatchObject({ ok: false });
    expect(await erasePersonDataAction(mentor.id, `${mentor.name} ${mentor.surname}`)).toMatchObject({ ok: false });
    const upcoming = await createAppointment({ mentorId: mentor.id, teamId: person.team.id, studentId: person.id, status: "CONFIRMED", startsInMinutes: 600 });
    expect(await erasePersonDataAction(person.id, fullName)).toMatchObject({ ok: false });
    await db.appointment.update({ where: { id: upcoming.id }, data: { status: "CANCELLED" } });
    for (const user of [instructor, mentor]) {
      signInAs(user);
      await expect(erasePersonDataAction(person.id, fullName)).rejects.toThrow();
    }
    expect(await db.user.findUniqueOrThrow({ where: { id: person.id } })).toMatchObject({ name: person.name, erasedAt: null });
    expect(await exists(person.files[0]!)).toBe(true);
  });

  it("leaves no trace of the person anywhere in the database or the storage, and keeps the counts", async () => {
    const person = await personWithHistory("sil");
    const bystander = await personWithHistory("kal");
    await db.user.update({ where: { id: person.id }, data: { isActive: false } });
    const before = await wholeDatabase();
    for (const trace of [person.name, person.surname, person.email, person.secret]) expect(before).toContain(trace);

    signInAs(admin);
    expect(await erasePersonDataAction(person.id, `${person.name} ${person.surname}`)).toEqual({ ok: true, data: { filesFailed: 0 } });

    const after = (await wholeDatabase()).toLocaleLowerCase("tr");
    for (const trace of [person.name, person.surname, person.email, person.secret, "KOD-sil"]) expect(after).not.toContain(trace.toLocaleLowerCase("tr"));
    for (const key of person.files) expect(await exists(key)).toBe(false);

    // What stays, without a name.
    expect(await db.user.findUniqueOrThrow({ where: { id: person.id } })).toMatchObject({ name: "Silinmiş", surname: "katılımcı", passwordHash: null, teamId: null, isActive: false });
    expect(await db.sessionAttendance.count({ where: { studentId: person.id, status: "PRESENT" } })).toBe(1);
    expect(await db.appointmentAttendee.count({ where: { userId: person.id } })).toBe(1);
    expect(await db.submission.findMany({ where: { studentId: person.id }, select: { grade: true, fileUrl: true } })).toEqual([{ grade: 80, fileUrl: "" }]);
    expect(await db.message.findUniqueOrThrow({ where: { id: person.reply.id } })).toMatchObject({ content: "Mentorun yanıtı" });
    expect(await db.auditLog.count({ where: { action: "user.created", targetId: person.id } })).toBe(1);
    expect(await db.auditLog.count({ where: { action: "user.data_erased", actorId: admin.id, targetId: person.id } })).toBe(1);
    expect(await db.team.findUniqueOrThrow({ where: { id: person.team.id } })).toMatchObject({ representativeId: null });
    expect(await db.notification.count({ where: { userId: mentor.id, title: "Başka bir bildirim" } })).toBeGreaterThanOrEqual(2);

    // Someone else's data is untouched.
    for (const trace of [bystander.name, bystander.email, bystander.secret, "KOD-kal"]) expect(after).toContain(trace.toLocaleLowerCase("tr"));
    for (const key of bystander.files) expect(await exists(key)).toBe(true);
    expect((await downloadSubmission(new Request("http://localhost/x"), { params: Promise.resolve({ submissionId: person.gradedSubmission.id }) })).status).toBe(404);
  });

  it("is final: no login, reactivation, password or second erase, and the lists don't show the row", async () => {
    const person = await createUser();
    await db.user.update({ where: { id: person.id }, data: { isActive: false } });
    signInAs(admin);
    expect((await listParticipantsForAdmin({ q: person.surname, page: 1 }, { active: false })).items.map((p) => p.id)).toEqual([person.id]);
    const fullName = `${person.name} ${person.surname}`;
    expect((await erasePersonDataAction(person.id, fullName)).ok).toBe(true);

    expect(await erasePersonDataAction(person.id, "Silinmiş katılımcı")).toMatchObject({ ok: false });
    expect(await setUserActiveAction({ userId: person.id, active: true })).toMatchObject({ ok: false });
    expect(await resetUserPasswordAction({ userId: person.id, password: "" })).toMatchObject({ ok: false });
    await expect(authorize({ email: person.email, password: "Test-Password-123", portal: "student", kvkkConsent: "true" }).then((u) => u ?? Promise.reject(new Error("refused")))).rejects.toThrow();
    expect((await download(person.id)).status).toBe(404);
    expect((await listParticipantsForAdmin({ q: "Silinmiş", page: 1 }, { active: false })).total).toBe(0);
    expect((await listUsers({ q: "silindi-" })).users).toEqual([]);
    // The address is free again for a new account.
    expect((await createUser({ email: person.email })).email).toBe(person.email);
  });
});
