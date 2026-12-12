import { hashPassword, verifyPassword } from "@/server/auth/password";
import { z } from "zod";
import { db } from "@/server/db";
import { getSessionUser } from "@/server/auth/guards";
import { recordAudit } from "@/server/audit";
import { signIn } from "@/server/auth";
import { fail, ok } from "@/lib/action-result";
import { changePasswordSchema } from "@/modules/identity/domain/password";
import { LOGIN_THROTTLE_LIMITS, PASSWORD_CHANGE_LOCKED_MESSAGE } from "@/modules/identity/domain/login-throttle";
import { loginThrottle } from "@/server/auth/login-throttle";
import { portalFor } from "@/modules/identity/domain/role";
import { isSameOrigin } from "@/modules/identity/domain/same-origin";

export const runtime = "nodejs";

/**
 * POST /api/account/password: the profile page's "Şifreyi güncelle".
 *
 * A route handler on purpose, not a server action: the change bumps `sessionVersion`, which signs out every
 * session including this one, and a server action re-renders the page in its own response (auth() refreshes
 * the session cookie there), so the layout guard would see the revoked token and log the user out. Here the
 * new token is issued in the same response and nothing is rendered; the form then refreshes the page.
 */
export async function POST(request: Request) {
  // Same-origin only (server actions get this check from Next.js; a route handler has to do it itself).
  const sameOrigin = isSameOrigin({
    origin: request.headers.get("origin"),
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
  });
  if (!sameOrigin) return Response.json(fail("Geçersiz istek."), { status: 403 });

  const user = await getSessionUser();
  if (!user) return Response.json(fail("Oturumun sona erdi; tekrar giriş yap."), { status: 401 });

  const parsed = changePasswordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json(fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors), { status: 400 });

  // Same in-memory throttle as the login: a stolen session must not be able to guess the password here.
  // Counted before the hash compare, so parallel requests can't all get past the check.
  const throttleKey = `password-change:${user.id}`;
  const attempt = loginThrottle.attempt([{ key: throttleKey, limit: LOGIN_THROTTLE_LIMITS.passwordChange }]);
  if (!attempt.allowed) {
    return Response.json(fail(PASSWORD_CHANGE_LOCKED_MESSAGE), { status: 429 });
  }

  const account = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true, email: true } });
  const valid = account?.passwordHash ? (await verifyPassword(parsed.data.currentPassword, account.passwordHash)).valid : false;
  if (!account || !valid) {
    if (attempt.locked.length) {
      await recordAudit({ action: "auth.login_locked", actorId: user.id, actorEmail: account?.email, targetType: "user", targetId: user.id, metadata: { by: "password_change" } });
      return Response.json(fail(PASSWORD_CHANGE_LOCKED_MESSAGE), { status: 429 });
    }
    return Response.json(fail("Mevcut şifre hatalı.", { currentPassword: ["Mevcut şifre hatalı."] }), { status: 400 });
  }
  loginThrottle.reset(throttleKey);

  // Signs out every session, including other devices that knew the old password...
  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(parsed.data.newPassword), mustChangePassword: false, sessionVersion: { increment: 1 } },
  });
  await recordAudit({ action: "auth.password_changed", actorId: user.id, actorEmail: account.email, targetType: "user", targetId: user.id });
  // ...and gives this browser a fresh token through the normal credentials flow. (Not a JWT "update"
  // trigger: its payload comes from the client, which could then raise its own sessionVersion.)
  try {
    // kvkkConsent "existing": no consent is recorded for a box the user didn't tick (an outdated one signs them out).
    await signIn("credentials", { email: account.email, password: parsed.data.newPassword, portal: portalFor(user.role), kvkkConsent: "existing", redirect: false });
  } catch (error) {
    // The password is changed either way; without a new token this session ends and the user logs in again.
    console.error("[account] re-issuing the session after a password change failed", error instanceof Error ? error.name : error);
    return Response.json(ok({ signedOut: true }));
  }
  return Response.json(ok({ signedOut: false }));
}
