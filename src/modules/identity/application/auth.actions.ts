"use server";

import { redirect } from "next/navigation";
import { AuthError, CredentialsSignin } from "next-auth";
import { z } from "zod";
import { db } from "@/server/db";
import { auth, signIn, signOut } from "@/server/auth";
import { fail, type ActionResult } from "@/lib/action-result";
import { homeFor, resolveAccess, safeCallbackPath } from "../domain/access-policy";
import { KVKK_UNREAD_MESSAGE, loginSchema } from "../domain/credentials";
import { LOGIN_LOCKED_MESSAGE, maskEmail } from "../domain/login-throttle";
import { PORTAL_LOGIN_PATH, portalFor, type Portal, type Role } from "../domain/role";

const ERROR_MESSAGES: Record<string, string> = {
  portal_mismatch: "Bu hesap farklı bir giriş kapısı kullanıyor. Lütfen doğru giriş sayfasını seçin.",
  inactive_account: "Hesabınız askıya alınmış. Destek ekibiyle iletişime geçin.",
  kvkk_required: KVKK_UNREAD_MESSAGE,
  rate_limited: LOGIN_LOCKED_MESSAGE,
  default: "E-posta adresi veya şifre hatalı.",
};

/**
 * Smart routing: honour a same-origin callbackUrl only if the role may open it,
 * otherwise land on the role's home. Redirecting straight there (rather than via "/")
 * keeps the address bar in sync with the page.
 */
function destinationFor(role: Role, callbackUrl: string | undefined): string {
  const safe = safeCallbackPath(callbackUrl);
  if (safe && safe !== "/" && resolveAccess(new URL(safe, "http://app.invalid").pathname, role).type === "allow") return safe;
  return homeFor(role);
}

export async function loginAction(portal: Portal, input: unknown, callbackUrl?: string): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);

  const { email, password } = parsed.data;
  try {
    await signIn("credentials", { email, password, portal, kvkkConsent: "true", redirect: false });
  } catch (error) {
    if (error instanceof CredentialsSignin) return fail(ERROR_MESSAGES[error.code] ?? ERROR_MESSAGES.default!);
    if (error instanceof AuthError) {
      console.error("[auth] signIn failed", { type: error.type, email: maskEmail(email), portal });
      return fail("Giriş sırasında bir sorun oluştu. Lütfen tekrar deneyin.");
    }
    throw error;
  }

  // authorize() verified the credentials and recorded the KVKK consent; read the role for routing.
  const user = await db.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { role: true } });
  redirect(user ? destinationFor(user.role, callbackUrl) : "/");
}

/** Ends the session and returns to the login page of the portal the account uses. */
export async function signOutAction(): Promise<void> {
  const role = (await auth())?.user.role;
  await signOut({ redirectTo: PORTAL_LOGIN_PATH[role ? portalFor(role) : "student"] });
}
