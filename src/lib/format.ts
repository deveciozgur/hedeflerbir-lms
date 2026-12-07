const LOCALE = "tr-TR";
const TIME_ZONE = "Europe/Istanbul";

const dateFormatter = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, day: "numeric", month: "long" });
const fullDateFormatter = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, day: "numeric", month: "long", year: "numeric" });
const shortDateFormatter = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, day: "numeric", month: "short" });
const fullDateTimeFormatter = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, dateStyle: "long", timeStyle: "short" });
const numericDateTimeFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const dateTimeFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "short",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const timeFormatter = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" });
const relativeFormatter = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });
const dayKeyFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const weekdayFormatter = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, weekday: "short" });
const dayNumberFormatter = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, day: "numeric" });
const longDayFormatter = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long" });

/** Calendar day in the platform time zone, e.g. "2026-11-03" — stable grouping key. */
export const dayKey = (date: Date) => dayKeyFormatter.format(date);
export const formatWeekday = (date: Date) => weekdayFormatter.format(date);
export const formatDayNumber = (date: Date) => dayNumberFormatter.format(date);
export const formatLongDay = (date: Date) => longDayFormatter.format(date);

/** "Bugün" / "Yarın" / "3 Kasım Salı", in the platform time zone. */
export function relativeDayLabel(date: Date, now: Date = new Date()): string {
  const key = dayKey(date);
  if (key === dayKey(now)) return "Bugün";
  if (key === dayKey(new Date(now.getTime() + 86_400_000))) return "Yarın";
  return formatLongDay(date);
}

/** "14:00 - 14:45" */
export const formatTimeRange = (start: Date, end: Date) => `${formatTime(start)} - ${formatTime(end)}`;

export const formatDate = (date: Date) => dateFormatter.format(date);
/** "31 Ekim 2026" — for documents that outlive the current year (certificates). */
export const formatFullDate = (date: Date) => fullDateFormatter.format(date);
export const formatDateTime = (date: Date) => dateTimeFormatter.format(date);
/** "8 Ara": chart axis labels. */
export const formatShortDate = (date: Date) => shortDateFormatter.format(date);
/** "7 Aralık 2026 14:30": report footers. */
export const formatFullDateTime = (date: Date) => fullDateTimeFormatter.format(date);
/** "07.12.2026 14:30": spreadsheet-style export cells. */
export const formatNumericDateTime = (date: Date) => numericDateTimeFormatter.format(date);
export const formatTime = (date: Date) => timeFormatter.format(date);
/** "8 Ara Sal 14:00 - 14:45": a start date-time and the end time (sessions never span midnight). */
export const formatDateTimeRange = (start: Date, end: Date) => `${formatDateTime(start)} - ${formatTime(end)}`;

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

export function formatRelative(date: Date, now: Date = new Date()): string {
  const diff = date.getTime() - now.getTime();
  for (const [unit, ms] of UNITS) {
    if (Math.abs(diff) >= ms) return relativeFormatter.format(Math.round(diff / ms), unit);
  }
  return relativeFormatter.format(0, "minute");
}

export function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} sa ${minutes % 60} dk` : `${minutes} dk`;
}

/** Countdown badge text: "45 dk kaldı", "5 saat kaldı", "2 gün kaldı"; "Şimdi" once it has started. */
export function formatCountdown(date: Date, now: Date = new Date()): string {
  const diff = date.getTime() - now.getTime();
  if (diff <= 0) return "Şimdi";
  if (diff < 3_600_000) return `${Math.max(1, Math.round(diff / 60_000))} dk kaldı`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)} saat kaldı`;
  return `${Math.floor(diff / 86_400_000)} gün kaldı`;
}
