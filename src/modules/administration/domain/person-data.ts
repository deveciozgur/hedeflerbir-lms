/**
 * Rules for one participant's personal data: what an admin can hand over (download) and erase (KVKK art. 11).
 * Erasing keeps the account row, so roll calls, grades and sessions still count, but nothing on it names anyone.
 */
export const ERASED_NAME = { name: "Silinmiş", surname: "katılımcı" } as const;
export const ERASED_TEXT = "Bu içerik silindi.";

/** Keeps the unique e-mail column filled; `.invalid` never resolves, so nothing can be sent or logged in with it. */
export const erasedEmail = (userId: string): string => `silindi-${userId}@silinmis.invalid`;

export interface EraseTarget {
  role: string;
  isActive: boolean;
  erasedAt: Date | null;
  name: string;
  surname: string;
}

const normalized = (value: string) => value.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase("tr");

/** Whether the typed confirmation is the person's full name (case and extra spaces don't matter). */
export const confirmsName = (typed: string, person: { name: string; surname: string }): boolean =>
  normalized(typed) === normalized(`${person.name} ${person.surname}`);

/** Null when the person may be erased, otherwise why not. `openSessions`: sessions still ahead with them as contact. */
export function eraseRefusal(target: EraseTarget, typedName: string, openSessions: number): string | null {
  if (target.erasedAt) return "Bu kişinin verisi zaten silinmiş.";
  if (target.role !== "STUDENT") return "Yalnızca katılımcı hesaplarının verisi silinebilir.";
  if (target.isActive) return "Önce hesabı askıya al.";
  if (openSessions > 0) return "Bu kişi yaklaşan ya da onay bekleyen bir mentorluk seansının temsilcisi. Önce seansı iptal et.";
  if (!confirmsName(typedName, target)) return "Yazdığın ad, kişinin adıyla aynı değil.";
  return null;
}

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

/** Case-insensitive under both rules: Turkish for names ("IŞIL"), plain for e-mails ("Isil@" would become "ısil@"). */
const mentions = (text: string, needle: string): boolean =>
  needle !== "" && (text.toLowerCase().includes(needle.toLowerCase()) || text.toLocaleLowerCase("tr").includes(needle.toLocaleLowerCase("tr")));

/** Removes every string that mentions one of `needles` (the person's e-mail or full name) from audit metadata. */
export function scrubJson(value: Json, needles: string[]): Json {
  if (typeof value === "string") return needles.some((needle) => mentions(value, needle)) ? "[silindi]" : value;
  if (Array.isArray(value)) return value.map((v) => scrubJson(v, needles));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubJson(v, needles)]));
  return value;
}

/** A section of the download: one record or a list of them, keyed by Turkish labels. */
export type DataRecord = Record<string, string | number | null>;
export type PersonData = Record<string, DataRecord | DataRecord[]>;

/** The same data as readable text, for a person who can't read JSON. */
export function renderPersonData(data: PersonData, heading: string): string {
  const lines = [heading, ""];
  const record = (r: DataRecord) => {
    for (const [label, value] of Object.entries(r)) lines.push(`${label}: ${value === null || value === "" ? "-" : value}`);
    lines.push("");
  };
  for (const [title, section] of Object.entries(data)) {
    lines.push(`== ${title} ==`);
    const records = Array.isArray(section) ? section : [section];
    if (records.length === 0) lines.push("Kayıt yok.", "");
    else records.forEach(record);
  }
  return lines.join("\r\n");
}

/** File name inside the ZIP: numbered, so two uploads with the same name both fit, and free of path characters. */
export const archivedFileName = (index: number, original: string): string =>
  `dosyalar/${String(index).padStart(2, "0")}-${original.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(-120)}`;
