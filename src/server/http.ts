import { fail } from "@/lib/action-result";

/** Error texts shared by the route handlers. */
export const HTTP_ERRORS = {
  unauthorized: "Bu işlem için giriş yapmalısın.",
  forbidden: "Bu işlem için yetkin yok.",
  notFound: "Aradığın kayıt bulunamadı.",
} as const;

/**
 * Every route handler error has the body the server actions return, `{ ok: false, error }`, so a client can
 * read `error` whatever failed. Errors are never cached.
 */
export const jsonError = (status: number, error: string, headers: Record<string, string> = {}): Response =>
  Response.json(fail(error), { status, headers: { "Cache-Control": "no-store", ...headers } });
