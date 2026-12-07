"use client";

import { formatDateTime, formatRelative } from "@/lib/format";

/**
 * "3 saat önce" style label for client components. The text depends on the current time, so the server's
 * render can differ from the browser's by a minute: suppressHydrationWarning keeps React from reporting
 * (and re-rendering the tree for) that expected difference. The absolute instant stays in `dateTime`.
 */
export function RelativeTime({ date, className }: { date: Date; className?: string }) {
  return (
    <time dateTime={date.toISOString()} title={formatDateTime(date)} className={className} suppressHydrationWarning>
      {formatRelative(date)}
    </time>
  );
}
