"use server";

import { after } from "next/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hashPassword } from "@/server/auth/password";
import { db } from "@/server/db";
import { generateToken, hashToken } from "@/server/auth/tokens";
import { recordAudit } from "@/server/audit";
import { emailDeliverySkipped } from "@/server/email";
import { clientIp, loginThrottle } from "@/server/auth/login-throttle";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import {
  canRequestReset,
  requestResetSchema,
  RESET_EMAIL_UNAVAILABLE_MESSAGE,
  RESET_REQUESTED_MESSAGE,
  RESET_TOKEN_TTL_MINUTES,
  resetPasswordSchema,
  tokenState,
  TOKEN_STATE_MESSAGES,
} from "../domain/password-reset";
import { LOGIN_THROTTLE_LIMITS, maskEmail, RESET_REQUESTS_LOCKED_MESSAGE } from "../domain/login-throttle";
import { PORTAL_LOGIN_PATH, portalFor } from "../domain/role";
import { sendPasswordChangedEmail, sendPasswordResetEmail } from "./password-reset.emails";

const HOUR = 3_600_000;

/**
 * Issues a token and e-mails it. Runs after the response so timing never reveals whether the account exists;
 * delivery failures therefore can't reach the form, so they go to the server log and the audit trail instead.
 */
async function issueResetToken(email: string): Promise<void> {
  const user = await db.user.findFirst({
    // Case-insensitive: older or hand-edited rows may hold mixed-case addresses.
    where: { email: { equals: email, mode: "insensitive" }, isActive: true },
    select: { id: true, name: true, email: true, _count: { select: { passwordResetTokens: { where: { createdAt: { gt: new Date(Date.now() - HOUR) } } } } } },
  });
  if (!user) {
    console.info(`[password-reset] no active account for ${maskEmail(email)}`);
    return;
  }
  if (!canRequestReset(user._count.passwordResetTokens)) {
    console.warn(`[password-reset] hourly limit reached for ${maskEmail(user.email)}`);
    return;
  }

  const { token, hash } = generateToken();
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60_000); // Date is an absolute instant; stored as UTC
  await db.$transaction([
    // Only the newest link works.
    db.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
    db.passwordResetToken.create({ data: { userId: user.id, tokenHash: hash, expiresAt } }),
  ]);
  await recordAudit({ action: "auth.password_reset_requested", actorId: user.id, actorEmail: user.email, targetType: "user", targetId: user.id });

  try {
    await sendPasswordResetEmail(user, token);
    console.info(`[password-reset] e-mail handed to the provider for ${maskEmail(user.email)}`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`[password-reset] e-mail to ${maskEmail(user.email)} failed: ${reason}`);
    await recordAudit({
      action: "auth.password_reset_email_failed",
      actorId: user.id,
      actorEmail: user.email,
      targetType: "user",
      targetId: user.id,
      metadata: { reason: reason.slice(0, 300) },
    });
  }
}

export async function requestPasswordResetAction(input: unknown): Promise<ActionResult<{ message: string }>> {
  const parsed = requestResetSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);

  const { email } = parsed.data;

  // Per-IP cap on top of the per-account hourly limit: one client cycling through addresses can't flood inboxes.
  // Every request counts (not only failures), and the answer never depends on whether the account exists.
  const ip = clientIp({ headers: await headers() });
  if (ip) {
    const key = `reset-request:${ip}`;
    if (loginThrottle.isLocked(key, LOGIN_THROTTLE_LIMITS.resetRequestIp)) return fail(RESET_REQUESTS_LOCKED_MESSAGE);
    if (loginThrottle.recordFailure(key, LOGIN_THROTTLE_LIMITS.resetRequestIp)) {
      console.warn(`[password-reset] request limit reached for one client (last address ${maskEmail(email)})`);
      await recordAudit({ action: "auth.login_locked", actorEmail: maskEmail(email), metadata: { by: "reset_request" } });
    }
  }

  if (emailDeliverySkipped()) {
    // No provider configured: a link would never arrive. Say so instead of promising an e-mail.
    console.error(`[password-reset] no e-mail provider (SMTP_HOST or RESEND_API_KEY) is set; reset for ${maskEmail(email)} cannot be e-mailed`);
    await recordAudit({ action: "auth.password_reset_email_failed", actorEmail: maskEmail(email), metadata: { reason: "no e-mail provider configured" } });
    return fail(RESET_EMAIL_UNAVAILABLE_MESSAGE);
  }
  after(() => issueResetToken(email).catch((error: unknown) => console.error("[password-reset] request failed", error)));
  return ok({ message: RESET_REQUESTED_MESSAGE });
}

export async function resetPasswordAction(input: unknown): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);

  const record = await db.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(parsed.data.token) },
    select: { id: true, expiresAt: true, usedAt: true, user: { select: { id: true, name: true, email: true, role: true, isActive: true } } },
  });
  const state = tokenState(record);
  if (state !== "valid") return fail(TOKEN_STATE_MESSAGES[state]);
  if (!record || !record.user.isActive) return fail(TOKEN_STATE_MESSAGES.missing);

  const passwordHash = await hashPassword(parsed.data.newPassword);
  const now = new Date();
  const consumed = await db.$transaction(async (tx) => {
    // Conditional consume — two concurrent submissions can't both succeed.
    const claim = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claim.count !== 1) return false;
    await tx.user.update({
      where: { id: record.user.id },
      data: { passwordHash, mustChangePassword: false, sessionVersion: { increment: 1 } }, // signs out every existing session
    });
    await tx.passwordResetToken.updateMany({ where: { userId: record.user.id, usedAt: null }, data: { usedAt: now } });
    return true;
  });
  if (!consumed) return fail(TOKEN_STATE_MESSAGES.used);
  await recordAudit({ action: "auth.password_reset", actorId: record.user.id, actorEmail: record.user.email });

  const loginPath = PORTAL_LOGIN_PATH[portalFor(record.user.role)];
  after(() => sendPasswordChangedEmail(record.user, loginPath).catch((e: unknown) => console.error("Password changed e-mail failed", e)));
  redirect(`${loginPath}?reset=success`);
}
