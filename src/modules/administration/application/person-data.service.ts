import "server-only";
import type { Prisma } from "@prisma/client";
import { db, lockKeys } from "@/server/db";
import { getStorage } from "@/server/storage";
import type { ZipEntry } from "@/server/export/zip";
import { formatFullDateTime } from "@/lib/format";
import { fullName } from "@/lib/utils";
import { ATTENDANCE_LABELS } from "@/modules/learning/domain/attendance";
import { keyFromAvatarUrl } from "@/modules/identity/domain/avatar-policy";
import { AUDIT_ACTIONS, isAuditAction } from "../domain/audit";
import {
  archivedFileName,
  ERASED_NAME,
  ERASED_TEXT,
  erasedEmail,
  eraseRefusal,
  renderPersonData,
  scrubJson,
  type PersonData,
} from "../domain/person-data";

const when = (date: Date | null) => (date ? formatFullDateTime(date) : null);

interface StoredFile {
  key: string;
  name: string;
}

/**
 * Everything the platform holds about one participant, for a KVKK access request. Left out on purpose: messages other
 * people wrote (their data), and admins' internal notes on sessions.
 */
export async function collectPersonData(userId: string): Promise<{ data: PersonData; files: StoredFile[] } | null> {
  const user = await db.user.findFirst({
    where: { id: userId, role: "STUDENT", erasedAt: null },
    select: {
      name: true, surname: true, email: true, avatarUrl: true, isActive: true, createdAt: true, emailReminders: true,
      kvkkFirstConsentAt: true, kvkkConsentAt: true, kvkkConsentVersion: true,
      profile: true,
      team: { select: { name: true } },
      enrollments: { select: { enrolledAt: true, status: true, course: { select: { title: true } } } },
      attendances: { orderBy: { session: { scheduleDate: "asc" } }, select: { status: true, session: { select: { title: true, scheduleDate: true } } } },
      submissions: {
        orderBy: { submittedAt: "asc" },
        select: {
          fileUrl: true, fileName: true, note: true, grade: true, feedback: true, submittedAt: true,
          assignment: { select: { title: true, maxScore: true } },
          reviews: { orderBy: { createdAt: "asc" }, select: { comment: true, createdAt: true, attachmentKey: true, attachmentName: true } },
        },
      },
      quizAttempts: { orderBy: { startedAt: "asc" }, select: { score: true, isPassed: true, startedAt: true, quiz: { select: { lesson: { select: { title: true } } } } } },
      mentoringAttendances: { select: { appointment: { select: { slot: { select: { startTime: true } }, mentor: { select: { name: true, surname: true } }, team: { select: { name: true } } } } } },
      badges: { select: { awardedAt: true, badge: { select: { name: true } } } },
      certificates: { select: { verificationCode: true, issuedAt: true, course: { select: { title: true } } } },
      sentMessages: { orderBy: { createdAt: "asc" }, select: { subject: true, content: true, createdAt: true, receiver: { select: { name: true, surname: true } } } },
      supportTickets: { orderBy: { createdAt: "asc" }, select: { subject: true, content: true, createdAt: true } },
      notifications: { orderBy: { createdAt: "asc" }, select: { title: true, body: true, createdAt: true } },
      auditLogs: { orderBy: { createdAt: "asc" }, select: { action: true, createdAt: true } },
    },
  });
  if (!user) return null;

  const files: StoredFile[] = [];
  const avatar = keyFromAvatarUrl(user.avatarUrl);
  if (avatar) files.push({ key: avatar, name: `profil-fotografi.${avatar.split(".").pop()}` });
  for (const s of user.submissions) {
    if (s.fileUrl) files.push({ key: s.fileUrl, name: s.fileName ?? "teslim" });
    for (const r of s.reviews) if (r.attachmentKey) files.push({ key: r.attachmentKey, name: r.attachmentName ?? "geri-bildirim" });
  }

  const links = Object.entries((user.profile?.socialLinks ?? {}) as Record<string, unknown>).filter(([, v]) => typeof v === "string" && v !== "");
  const data: PersonData = {
    Hesap: {
      Ad: user.name, Soyad: user.surname, "E-posta": user.email, Durum: user.isActive ? "Aktif" : "Askıda", "Kayıt tarihi": when(user.createdAt),
      Takım: user.team?.name ?? null, "E-posta hatırlatmaları": user.emailReminders ? "Açık" : "Kapalı",
      "Aydınlatma metni ilk onayı": when(user.kvkkFirstConsentAt), "Son onay": when(user.kvkkConsentAt), "Onaylanan sürüm": user.kvkkConsentVersion,
    },
    Profil: {
      Okul: user.profile?.school ?? null, Bölüm: user.profile?.department ?? null, Şehir: user.profile?.city ?? null, Unvan: user.profile?.title ?? null,
      "Uzmanlık alanı": user.profile?.expertiseArea ?? null, Hakkımda: user.profile?.bio ?? null, Hedefler: user.profile?.goals ?? null,
      "Sosyal bağlantılar": links.map(([k, v]) => `${k}: ${v as string}`).join(", ") || null,
    },
    Kayıtlar: user.enrollments.map((e) => ({ Eğitim: e.course.title, Durum: e.status === "COMPLETED" ? "Tamamlandı" : "Devam ediyor", "Kayıt tarihi": when(e.enrolledAt) })),
    Yoklama: user.attendances.map((a) => ({ Eğitim: a.session.title, Tarih: when(a.session.scheduleDate), Durum: ATTENDANCE_LABELS[a.status] })),
    Ödevler: user.submissions.map((s) => ({
      Ödev: s.assignment.title, "Teslim tarihi": when(s.submittedAt), Dosya: s.fileName, Notun: s.note,
      Puan: s.grade === null ? null : `${s.grade} / ${s.assignment.maxScore}`, "Geri bildirim": s.feedback,
      "Değerlendirmeler": s.reviews.map((r) => `${when(r.createdAt)}: ${r.comment}`).join(" | ") || null,
    })),
    Quizler: user.quizAttempts.map((q) => ({ Quiz: q.quiz.lesson?.title ?? null, Tarih: when(q.startedAt), Puan: q.score, Sonuç: q.isPassed ? "Geçti" : "Geçmedi" })),
    "Mentorluk seansları": user.mentoringAttendances.map(({ appointment: a }) => ({ Tarih: when(a.slot.startTime), Mentor: fullName(a.mentor), Takım: a.team?.name ?? null })),
    Rozetler: user.badges.map((b) => ({ Rozet: b.badge.name, Tarih: when(b.awardedAt) })),
    Sertifikalar: user.certificates.map((c) => ({ Eğitim: c.course.title, Kod: c.verificationCode, Tarih: when(c.issuedAt) })),
    "Gönderilen mesajlar": user.sentMessages.map((m) => ({ Alıcı: fullName(m.receiver), Konu: m.subject, Tarih: when(m.createdAt), Mesaj: m.content })),
    "Destek talepleri": user.supportTickets.map((t) => ({ Konu: t.subject, Tarih: when(t.createdAt), İçerik: t.content })),
    Bildirimler: user.notifications.map((n) => ({ Başlık: n.title, İçerik: n.body, Tarih: when(n.createdAt) })),
    "Hesap hareketleri": user.auditLogs.map((a) => ({ Olay: isAuditAction(a.action) ? AUDIT_ACTIONS[a.action] : a.action, Tarih: when(a.createdAt) })),
  };
  return { data, files };
}

/** The ZIP's entries: readable text, the same data as JSON, then each uploaded file; missing ones are listed, not fatal. */
export async function* personDataEntries({ data, files }: { data: PersonData; files: StoredFile[] }, now: Date): AsyncGenerator<ZipEntry> {
  const text = (value: string) => new TextEncoder().encode(`\uFEFF${value}`);
  yield { name: "kisisel-veriler.txt", load: () => text(renderPersonData(data, `HedeflerBir: kişisel veri dökümü (${formatFullDateTime(now)})`)) };
  yield { name: "kisisel-veriler.json", load: () => new TextEncoder().encode(JSON.stringify(data, null, 2)) };

  const storage = getStorage();
  const missing: string[] = [];
  for (const [i, file] of files.entries()) {
    let bytes: Uint8Array;
    try {
      bytes = await storage.read(file.key);
    } catch (error) {
      console.error("[person-data] stored file missing", { error: error instanceof Error ? error.name : "unknown" });
      missing.push(file.name);
      continue;
    }
    yield { name: archivedFileName(i + 1, file.name), load: () => bytes };
  }
  if (missing.length > 0) yield { name: "eksik-dosyalar.txt", load: () => text(["Sunucuda bulunamayan dosyalar:", ...missing].join("\r\n")) };
}

export type EraseResult = { ok: true; files: number; filesFailed: number; messages: number } | { ok: false; reason: string };

/**
 * Erases one suspended participant in place. The account row stays under a neutral name, so roll calls, grades and
 * completed sessions keep their counts; everything that names the person or that they wrote goes, including the copies in
 * other people's notifications (message previews) and in the audit trail. Files are deleted after the commit: a file
 * without a row is harmless, a row without its file is not recoverable. Weekly backups keep the old state for 8 weeks.
 */
export async function erasePerson(userId: string, typedName: string, now = new Date()): Promise<EraseResult> {
  const outcome = await db.$transaction(
    async (tx) => {
      // The lock role, suspension and team changes take: nobody reactivates the account meanwhile.
      await lockKeys(tx, "admins");
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, surname: true, email: true, role: true, isActive: true, erasedAt: true, avatarUrl: true },
      });
      if (!user) return { ok: false as const, reason: "Katılımcı bulunamadı." };
      const openSessions = await tx.appointment.count({ where: { studentId: userId, status: { in: ["PENDING", "CONFIRMED"] }, slot: { endTime: { gt: now } } } });
      const refusal = eraseRefusal(user, typedName, openSessions);
      if (refusal) return { ok: false as const, reason: refusal };

      const keys = await fileKeysOf(tx, userId, user.avatarUrl);
      const messages = await eraseWrittenContent(tx, userId);
      await eraseWork(tx, userId);
      await scrubAuditTrail(tx, user);
      await tx.notification.deleteMany({ where: { OR: [{ userId }, { type: "APPOINTMENT_BOOKED", title: { contains: fullName(user) } }] } });
      await tx.team.updateMany({ where: { representativeId: userId }, data: { representativeId: null } });
      await tx.user.update({
        where: { id: userId },
        data: {
          ...ERASED_NAME,
          email: erasedEmail(userId),
          passwordHash: null,
          avatarUrl: null,
          teamId: null,
          emailReminders: false,
          sessionVersion: { increment: 1 },
          erasedAt: now,
        },
      });
      return { ok: true as const, keys, messages };
    },
    { timeout: 60_000, maxWait: 15_000 },
  );
  if (!outcome.ok) return outcome;

  const storage = getStorage();
  let filesFailed = 0;
  for (const key of outcome.keys) {
    try {
      await storage.delete(key);
    } catch (error) {
      filesFailed++;
      console.error("[person-data] file not deleted", { key, error: error instanceof Error ? error.message : error });
    }
  }
  return { ok: true, files: outcome.keys.length - filesFailed, filesFailed, messages: outcome.messages };
}

type Tx = Prisma.TransactionClient;

async function fileKeysOf(tx: Tx, userId: string, avatarUrl: string | null): Promise<string[]> {
  const [submissions, reviews] = await Promise.all([
    tx.submission.findMany({ where: { studentId: userId }, select: { fileUrl: true } }),
    tx.assignmentFeedback.findMany({ where: { submission: { studentId: userId }, attachmentKey: { not: null } }, select: { attachmentKey: true } }),
  ]);
  return [...submissions.map((s) => s.fileUrl), ...reviews.map((r) => r.attachmentKey), keyFromAvatarUrl(avatarUrl)].filter((k): k is string => Boolean(k));
}

/** Messages and support tickets, with their echoes in other people's notifications. Returns how many messages. */
async function eraseWrittenContent(tx: Tx, userId: string): Promise<number> {
  const sent = await tx.message.findMany({ where: { senderId: userId }, select: { id: true, parentId: true } });
  const threads = [...new Set(sent.map((m) => m.parentId ?? m.id))];
  await tx.message.updateMany({ where: { senderId: userId }, data: { content: ERASED_TEXT } });
  // The subject is written once, by whoever opened the thread, and repeated on every reply.
  const opened = sent.filter((m) => m.parentId === null).map((m) => m.id);
  await tx.message.updateMany({ where: { OR: [{ id: { in: opened } }, { parentId: { in: opened } }] }, data: { subject: ERASED_TEXT } });
  for (const thread of threads) await tx.notification.deleteMany({ where: { type: "NEW_MESSAGE", href: { endsWith: `/${thread}` } } });

  const tickets = await tx.supportTicket.findMany({ where: { requesterId: userId }, select: { subject: true } });
  for (const { subject } of tickets) {
    await tx.notification.deleteMany({ where: { title: `Yeni destek talebi: ${subject}` } });
    await tx.message.updateMany({ where: { receiverId: userId, subject: { contains: subject } }, data: { subject: ERASED_TEXT } });
  }
  await tx.supportTicket.deleteMany({ where: { requesterId: userId } });
  return sent.length;
}

/** Graded submissions stay as a bare score; the others say nothing without the file and go. */
async function eraseWork(tx: Tx, userId: string): Promise<void> {
  await tx.submission.deleteMany({ where: { studentId: userId, grade: null } });
  await tx.assignmentFeedback.deleteMany({ where: { submission: { studentId: userId } } });
  await tx.submission.updateMany({ where: { studentId: userId }, data: { fileUrl: "", fileName: null, note: null, feedback: null } });
  await tx.quizAttempt.updateMany({ where: { userId }, data: { answers: {} } });
  // Sessions of a team describe the team's work; one without a team was about this person.
  await tx.appointment.updateMany({ where: { studentId: userId, teamId: null }, data: { notes: null, adminNotes: null } });
  await tx.certificate.deleteMany({ where: { userId } });
  await tx.userBadge.deleteMany({ where: { userId } });
  await tx.lessonView.deleteMany({ where: { userId } });
  await tx.learningActivity.deleteMany({ where: { userId } });
  await tx.passwordResetToken.deleteMany({ where: { userId } });
  await tx.profile.deleteMany({ where: { userId } });
}

/** The events stay (who did what, when); the person's e-mail and name leave them. */
async function scrubAuditTrail(tx: Tx, user: { id: string; name: string; surname: string; email: string }): Promise<void> {
  await tx.auditLog.updateMany({ where: { OR: [{ actorId: user.id }, { actorEmail: { equals: user.email, mode: "insensitive" } }] }, data: { actorEmail: null } });
  const needles = [user.email, fullName(user)];
  const rows = await tx.auditLog.findMany({
    where: { OR: [{ actorId: user.id }, { targetId: user.id }, { metadata: { path: ["email"], equals: user.email } }] },
    select: { id: true, metadata: true },
  });
  for (const row of rows) {
    const scrubbed = scrubJson(row.metadata as Parameters<typeof scrubJson>[0], needles);
    if (JSON.stringify(scrubbed) !== JSON.stringify(row.metadata)) await tx.auditLog.update({ where: { id: row.id }, data: { metadata: scrubbed as Prisma.InputJsonValue } });
  }
}
