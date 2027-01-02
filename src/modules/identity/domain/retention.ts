/**
 * How long personal data is kept after a programme ends (decided on 1 Jan 2027, `docs/kvkk-lawyer-questions.md`).
 * One source for the KVKK notice text (`kvkk-notice.ts`) and the retention report
 * (`administration/application/retention-report.service.ts`). When a period passes, the data is to be erased or anonymised;
 * nothing in the application does that yet: the report only counts.
 */
export const RETENTION_CATEGORIES = [
  { key: "account", label: "Hesap ve profil bilgileri", years: 2 },
  { key: "attendance", label: "Yoklama kayıtları", years: 2 },
  { key: "assignments", label: "Ödev teslimleri ve dosyaları", years: 2 },
  { key: "mentoring", label: "Mentorluk seansı kayıtları", years: 2 },
  { key: "messages", label: "Mesajlar", years: 1 },
  { key: "notifications", label: "Bildirimler", years: 1 },
  { key: "audit", label: "Denetim kayıtları", years: 2 },
  { key: "certificates", label: "Sertifikalar", years: 10 },
] as const;

export type RetentionKey = (typeof RETENTION_CATEGORIES)[number]["key"];

export interface RetentionStatus {
  key: RetentionKey;
  label: string;
  years: number;
  /** Null while the programme has no end date (no training scheduled yet). */
  deadline: Date | null;
  expired: boolean;
}

/** The programme's end plus `years`, on the same calendar day (29 Feb falls back to 28 Feb). */
export function retentionDeadline(programEnd: Date, years: number): Date {
  const deadline = new Date(programEnd);
  deadline.setUTCFullYear(programEnd.getUTCFullYear() + years);
  if (deadline.getUTCMonth() !== programEnd.getUTCMonth()) deadline.setUTCDate(0);
  return deadline;
}

/** Each category's deadline and whether it has passed. The clock starts when the programme ends, not before. */
export function retentionStatus(programEnd: Date | null, now: Date): RetentionStatus[] {
  return RETENTION_CATEGORIES.map(({ key, label, years }) => {
    const deadline = programEnd ? retentionDeadline(programEnd, years) : null;
    return { key, label, years, deadline, expired: deadline !== null && now.getTime() > deadline.getTime() };
  });
}
