import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { credentialsSchema, portalSchema } from "@/modules/identity/domain/credentials";
import { canUsePortal } from "@/modules/identity/domain/role";
import { loginThrottleRules, maskEmail } from "@/modules/identity/domain/login-throttle";
import { KVKK_NOTICE } from "@/modules/identity/domain/kvkk";
import { authConfig } from "./auth.config";
import { clientIp, forwardedShape, loginThrottle } from "./login-throttle";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "./password";

export class PortalMismatchError extends CredentialsSignin {
  override code = "portal_mismatch";
}

export class InactiveAccountError extends CredentialsSignin {
  override code = "inactive_account";
}

export class LoginLockedError extends CredentialsSignin {
  override code = "rate_limited";
}

export class ConsentRequiredError extends CredentialsSignin {
  override code = "kvkk_required";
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
      // kvkkConsent is checked here, not only in the form: direct POSTs to the callback route must not skip it.
      credentials: { email: {}, password: {}, portal: {}, kvkkConsent: {} },
      async authorize(raw, request) {
        const credentials = credentialsSchema.safeParse(raw);
        const portal = portalSchema.safeParse(raw.portal);
        if (!credentials.success || !portal.success) {
          authLog("invalid input", { emailValid: credentials.success, portal: raw.portal });
          return null;
        }
        const { email } = credentials.data;
        const masked = maskEmail(email);
        // "existing": the profile's password change signs the user in again (api/account/password). Nobody ticks a
        // box there, so no new consent is recorded; it is accepted only if the account already consented to the
        // current notice version (checked below, once the password is verified).
        const consent = raw.kvkkConsent === "true" || raw.kvkkConsent === true ? "given" : raw.kvkkConsent === "existing" ? "existing" : null;
        if (!consent) {
          authLog("kvkk consent missing", { email: masked, portal: portal.data });
          throw new ConsentRequiredError();
        }

        // Brute-force guard, also for direct POSTs to the callback route: the attempt is counted before any DB or
        // hash work, in one synchronous step, so parallel requests can't all pass while the first compare runs.
        // Outcomes that aren't a wrong password give the attempt back (`release`).
        const rules = loginThrottleRules(email, clientIp(request));
        const attempt = loginThrottle.attempt(rules);
        if (!attempt.allowed) {
          authLog("locked out", { email: masked });
          throw new LoginLockedError();
        }
        const release = () => rules.forEach((rule) => loginThrottle.forgive(rule.key));
        const { hops, ipHeaders } = forwardedShape(request);
        // `auditEmail` is masked for addresses with no account: the audit log keeps no personal data of people
        // who never registered (KVKK data minimisation); registered accounts keep the full address.
        const countFailure = async (auditEmail: string) => {
          const [first] = attempt.locked;
          if (first) {
            const by = first.key.startsWith("email-ip:") ? "email_ip" : first.key.startsWith("ip:") ? "ip" : "email";
            await recordAudit({ action: "auth.login_locked", actorEmail: auditEmail, metadata: { by, portal: portal.data, hops, ipHeaders } });
          }
        };

        let user;
        try {
          // Case-insensitive: every write path lowercases, but older or hand-edited rows may not be.
          user = await db.user.findFirst({
            where: { email: { equals: email, mode: "insensitive" } },
            select: { id: true, email: true, name: true, surname: true, role: true, passwordHash: true, isActive: true, sessionVersion: true, kvkkFirstConsentAt: true, kvkkConsentVersion: true },
          });
        } catch (error) {
          release();
          authLog("database lookup failed", { email: masked, error: error instanceof Error ? `${error.name}: ${error.message}` : error });
          throw error;
        }
        if (!user) {
          await verifyAgainstDummy(credentials.data.password); // same cost as a real check (timing)
          authLog("user not found", { email: masked });
          await countFailure(masked);
          await recordAudit({ action: "auth.login_failed", actorEmail: masked, metadata: { reason: "unknown_email", portal: portal.data, hops, ipHeaders } });
          return null;
        }
        if (!user.passwordHash) {
          await verifyAgainstDummy(credentials.data.password);
          authLog("user has no password hash", { email: masked });
          await countFailure(email);
          await recordAudit({ action: "auth.login_failed", actorId: user.id, actorEmail: email, metadata: { reason: "no_password", portal: portal.data, hops, ipHeaders } });
          return null;
        }

        const { valid, needsRehash } = await verifyPassword(credentials.data.password, user.passwordHash);
        const failed = (reason: string) =>
          recordAudit({ action: "auth.login_failed", actorId: user.id, actorEmail: email, metadata: { reason, portal: portal.data, hops, ipHeaders } });
        if (!valid) {
          authLog("password mismatch", { email: masked });
          await countFailure(email);
          await failed("wrong_password");
          return null;
        }
        // The password was right: whatever happens next is not a guessing attempt.
        release();
        if (needsRehash) {
          // Legacy bcrypt (or older scrypt parameters): store the current format. Only if the hash is still the one checked.
          const oldHash = user.passwordHash;
          await hashPassword(credentials.data.password)
            .then((passwordHash) => db.user.updateMany({ where: { id: user.id, passwordHash: oldHash }, data: { passwordHash } }))
            .catch((error) => authLog("rehash failed", { email: masked, error: error instanceof Error ? error.name : error }));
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
        if (consent === "existing" && user.kvkkConsentVersion !== KVKK_NOTICE.version) {
          authLog("kvkk consent outdated on re-sign-in", { email: masked });
          throw new ConsentRequiredError();
        }
        for (const rule of rules) if (!rule.key.startsWith("ip:")) loginThrottle.reset(rule.key);
        if (consent === "given") {
          // Consent evidence: when, which notice version, and the first time (kept, never overwritten).
          const consentAt = new Date();
          await db.user.update({
            where: { id: user.id },
            data: { kvkkConsentAt: consentAt, kvkkConsentVersion: KVKK_NOTICE.version, kvkkFirstConsentAt: user.kvkkFirstConsentAt ?? consentAt },
          });
        }
        await recordAudit({
          action: "auth.login_success",
          actorId: user.id,
          actorEmail: email,
          metadata: { portal: portal.data, kvkkVersion: KVKK_NOTICE.version, ...(consent === "existing" ? { reauth: true } : {}) },
        });

        return { id: user.id, email: user.email, name: `${user.name} ${user.surname}`, role: user.role, sessionVersion: user.sessionVersion };
      },
    }),
  ],
});
