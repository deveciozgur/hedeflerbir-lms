import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { credentialsSchema, portalSchema } from "@/modules/identity/domain/credentials";
import { canUsePortal } from "@/modules/identity/domain/role";
import { LOGIN_THROTTLE_LIMITS, maskEmail } from "@/modules/identity/domain/login-throttle";
import { authConfig } from "./auth.config";
import { clientIp, loginThrottle } from "./login-throttle";

export class PortalMismatchError extends CredentialsSignin {
  override code = "portal_mismatch";
}

export class InactiveAccountError extends CredentialsSignin {
  override code = "inactive_account";
}

export class LoginLockedError extends CredentialsSignin {
  override code = "rate_limited";
}

/**
 * Login diagnostics. Every failed attempt logs its reason (never the password) so a
 * "Giriş sırasında bir sorun oluştu" in production can be traced in the server logs:
 * that message means authorize() threw, typically because the database is unreachable
 * or not migrated, or AUTH_SECRET is missing. E-mails are masked (KVKK); the audit log keeps the full address.
 */
const authLog = (event: string, details: Record<string, unknown>) => console.error(`[auth] ${event}`, details);

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  logger: {
    error(error) {
      if (error.name === "CredentialsSignin") return; // already logged with its reason by authorize()
      const cause = error.cause instanceof Error ? error.cause : (error.cause as { err?: unknown } | undefined)?.err;
      authLog(error.name, {
        message: error.message,
        cause: cause instanceof Error ? `${cause.name}: ${cause.message}` : cause,
      });
    },
  },
  providers: [
    Credentials({
      credentials: { email: {}, password: {}, portal: {} },
      async authorize(raw, request) {
        const credentials = credentialsSchema.safeParse(raw);
        const portal = portalSchema.safeParse(raw.portal);
        if (!credentials.success || !portal.success) {
          authLog("invalid input", { emailValid: credentials.success, portal: raw.portal });
          return null;
        }
        const { email } = credentials.data;
        const masked = maskEmail(email);

        // Brute-force guard: checked before any DB or bcrypt work, also for direct POSTs to the callback route.
        const emailKey = `email:${email.toLowerCase()}`;
        const ip = clientIp(request);
        const ipKey = ip ? `ip:${ip}` : null;
        if (loginThrottle.isLocked(emailKey, LOGIN_THROTTLE_LIMITS.email) || (ipKey && loginThrottle.isLocked(ipKey, LOGIN_THROTTLE_LIMITS.ip))) {
          authLog("locked out", { email: masked });
          throw new LoginLockedError();
        }
        const countFailure = async () => {
          const emailLocked = loginThrottle.recordFailure(emailKey, LOGIN_THROTTLE_LIMITS.email);
          const ipLocked = ipKey ? loginThrottle.recordFailure(ipKey, LOGIN_THROTTLE_LIMITS.ip) : false;
          if (emailLocked || ipLocked) {
            await recordAudit({ action: "auth.login_locked", actorEmail: email, metadata: { by: emailLocked ? "email" : "ip", portal: portal.data } });
          }
        };

        let user;
        try {
          user = await db.user.findUnique({
            where: { email },
            select: { id: true, email: true, name: true, surname: true, role: true, passwordHash: true, isActive: true, sessionVersion: true },
          });
        } catch (error) {
          authLog("database lookup failed", { email: masked, error: error instanceof Error ? `${error.name}: ${error.message}` : error });
          throw error;
        }
        if (!user) {
          authLog("user not found", { email: masked });
          await countFailure();
          await recordAudit({ action: "auth.login_failed", actorEmail: email, metadata: { reason: "unknown_email", portal: portal.data } });
          return null;
        }
        if (!user.passwordHash) {
          authLog("user has no password hash", { email: masked });
          await countFailure();
          await recordAudit({ action: "auth.login_failed", actorId: user.id, actorEmail: email, metadata: { reason: "no_password", portal: portal.data } });
          return null;
        }

        const valid = await bcrypt.compare(credentials.data.password, user.passwordHash);
        const failed = (reason: string) =>
          recordAudit({ action: "auth.login_failed", actorId: user.id, actorEmail: email, metadata: { reason, portal: portal.data } });
        if (!valid) {
          authLog("password mismatch", { email: masked, bcrypt: false });
          await countFailure();
          await failed("wrong_password");
          return null;
        }
        if (!user.isActive) {
          authLog("inactive account", { email: masked });
          await failed("inactive_account");
          throw new InactiveAccountError();
        }
        if (!canUsePortal(user.role, portal.data)) {
          authLog("portal mismatch", { email: masked, role: user.role, portal: portal.data });
          await failed("portal_mismatch");
          throw new PortalMismatchError();
        }
        loginThrottle.reset(emailKey);
        await recordAudit({ action: "auth.login_success", actorId: user.id, actorEmail: email, metadata: { portal: portal.data } });

        return { id: user.id, email: user.email, name: `${user.name} ${user.surname}`, role: user.role, sessionVersion: user.sessionVersion };
      },
    }),
  ],
});
