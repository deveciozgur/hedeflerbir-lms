/**
 * Version of the KVKK notice shown on the login pages (`ui/kvkk-notice.tsx`). Every login records the version the
 * person agreed to (`User.kvkkConsentVersion`) next to the time, so consent can be tied to the exact text later.
 * Bump both fields whenever the notice text changes; formatting-only edits don't count.
 */
export const KVKK_NOTICE = { version: "2026-11-02", label: "2 Kasım 2026" } as const;
