import "server-only";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { mapPool, retry } from "@/lib/concurrency";
import { KVKK_PAGE_PATH } from "@/modules/identity/domain/kvkk";
import { maskEmail } from "@/modules/identity/domain/login-throttle";
import { generateToken } from "@/server/auth/tokens";
import { appUrl, sendEmail } from "@/server/email";
import { TransactionalEmail } from "@/server/email/templates/transactional-email";

/** Invitations stay valid longer than password resets (30 min): people open them days later. */
export const INVITE_TOKEN_TTL_HOURS = 72;

interface Invitee {
  id: string;
  name: string;
  email: string;
}

/**
 * Creates one-time "set your password" links, reusing the password reset flow. One insert for the whole batch
 * (a CSV import can invite up to 500 people), returned in the order of `users`.
 */
export async function createInviteLinks<T extends Invitee>(users: T[]): Promise<Array<{ user: T; link: string }>> {
  if (users.length === 0) return [];
  const expiresAt = new Date(Date.now() + INVITE_TOKEN_TTL_HOURS * 3_600_000);
  const invites = users.map((user) => ({ user, ...generateToken() }));
  await db.passwordResetToken.createMany({ data: invites.map(({ user, hash }) => ({ userId: user.id, tokenHash: hash, expiresAt })) });
  return invites.map(({ user, token }) => ({ user, link: appUrl(`/reset-password?token=${encodeURIComponent(token)}`) }));
}

export function sendAccountInviteEmail(to: Invitee, link: string) {
  return sendEmail({
    to: to.email,
    subject: "HedeflerBir hesabın oluşturuldu",
    react: (
      <TransactionalEmail
        preview="HedeflerBir hesabın için şifreni belirle"
        heading="Hesabın hazır"
        greeting={`Merhaba ${to.name},`}
        intro={`HedeflerBir LMS'te senin için bir hesap oluşturuldu. Aşağıdaki butonla şifreni belirleyip giriş yapabilirsin. Bağlantı ${INVITE_TOKEN_TTL_HOURS} saat geçerlidir ve yalnızca bir kez kullanılabilir.`}
        details={[{ label: "E-posta", value: to.email }]}
        cta={{ label: "Şifremi belirle", href: link }}
        footnote={{
          text: "Hesabın oluşturulurken adın, soyadın ve e-posta adresin kaydedildi. Kişisel verilerinin nasıl işlendiğini buradan okuyabilirsin:",
          link: { label: "KVKK Aydınlatma Metni", href: appUrl(KVKK_PAGE_PATH) },
        }}
      />
    ),
  });
}

/** Parallel invitation sends; the SMTP pool rate-limits on top of this. */
const INVITE_CONCURRENCY = 3;
const INVITE_ATTEMPTS = 3;
const INVITE_RETRY_DELAY_MS = 2_000;

/**
 * Sends a batch of invitations (run it inside `after()`): a few at a time, each retried twice on a provider
 * error. Every invitation that still fails is audited (`user.invite_email_failed`) and the admin who started the
 * import gets one notification with the count, so nobody silently waits for an e-mail that never comes.
 */
export async function deliverInvites(invites: ReadonlyArray<{ user: Invitee; link: string }>, adminId: string): Promise<{ sent: number; failed: number }> {
  const outcomes = await mapPool(invites, INVITE_CONCURRENCY, async ({ user, link }) => {
    try {
      await retry(() => sendAccountInviteEmail(user, link), INVITE_ATTEMPTS, INVITE_RETRY_DELAY_MS);
      return null;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.error(`[invite] e-mail to ${maskEmail(user.email)} failed: ${reason}`);
      return { user, reason };
    }
  });
  const failures = outcomes.filter((o) => o !== null);

  for (const { user, reason } of failures) {
    await recordAudit({
      action: "user.invite_email_failed",
      actorId: adminId,
      targetType: "user",
      targetId: user.id,
      metadata: { email: user.email, reason: reason.slice(0, 300) },
    });
  }
  if (failures.length > 0) {
    await db.notification
      .create({
        data: {
          userId: adminId,
          type: "SYSTEM",
          title: `${failures.length} davet e-postası gönderilemedi`,
          body: "Bu kişilere \"Şifre sıfırla\" ile geçici şifre verebilirsin. Hangi hesaplar olduğu Denetim Kayıtları'nda.",
          href: "/admin/audit?filter=user",
        },
      })
      .catch((error: unknown) => console.error("[invite] admin notification failed", error));
  }
  return { sent: invites.length - failures.length, failed: failures.length };
}
