/**
 * Version of the KVKK notice (`kvkk-notice.ts`, shown on the login pages and on `/kvkk`). Every login records the
 * version the person confirmed having read (`User.kvkkConsentVersion`) next to the time, so the confirmation can be
 * tied to the exact text later. The columns keep their "consent" names from when the checkbox asked for explicit
 * consent; since version 2027-01-01 it only confirms that the notice was read (the legal basis is the contract).
 * Bump both fields whenever the notice text changes; formatting-only edits don't count.
 */
export const KVKK_NOTICE = { version: "2027-01-01", label: "1 Ocak 2027" } as const;

/** Where data-subject requests go; printed in the notice. */
export const KVKK_CONTACT_EMAIL = "info@hedeflerbir.com";

/** The notice as a page of its own: public, so the link in an invitation e-mail works before the first login. */
export const KVKK_PAGE_PATH = "/kvkk";
