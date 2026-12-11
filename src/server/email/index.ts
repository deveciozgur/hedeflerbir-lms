import "server-only";
import type { ReactElement } from "react";
import { render } from "@react-email/render";
import { Resend } from "resend";
import type { Transporter } from "nodemailer";
import { appBaseUrl, configured, warnOnce } from "@/server/config";
import { withTimeout } from "@/lib/concurrency";
import { maskEmail, maskEmailsIn } from "@/modules/identity/domain/login-throttle";

const RESEND_TIMEOUT_MS = 20_000;

export interface EmailMessage {
  to: string;
  subject: string;
  react: ReactElement;
}

const DEFAULT_FROM = "HedeflerBir <noreply@hedeflerbir.com>";
const fromAddress = () => (configured(process.env.EMAIL_FROM) ? process.env.EMAIL_FROM : DEFAULT_FROM);
/** "<noreply@x.com>" for error messages: never the display name, never credentials. */
const bareFrom = (from: string) => from.replace(/^.*</, "<");

type Provider = "smtp" | "resend" | null;

/** Our own mail server (SMTP_*) wins over Resend; with neither, e-mails are skipped. */
function provider(): Provider {
  if (configured(process.env.SMTP_HOST)) return "smtp";
  if (configured(process.env.RESEND_API_KEY)) return "resend";
  return null;
}

let resendClient: Resend | undefined;
let smtpTransport: Transporter | undefined;

/**
 * SMTP_HOST, SMTP_PORT (default 465), SMTP_USER, SMTP_PASSWORD; SMTP_SECURE=false for STARTTLS on 587
 * (defaults to TLS on 465, STARTTLS otherwise). Loaded lazily: nodemailer is only needed when SMTP is used.
 * Pooled: a CSV import's invitations reuse a few connections at a bounded rate instead of opening one each,
 * which mail servers (Hostinger's included) throttle or refuse.
 */
async function getSmtpTransport(): Promise<Transporter> {
  if (smtpTransport) return smtpTransport;
  const { createTransport } = await import("nodemailer");
  const port = Number(process.env.SMTP_PORT) || 465;
  const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
  const user = process.env.SMTP_USER;
  smtpTransport = createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: secureEnv ? secureEnv === "true" : port === 465,
    requireTLS: port !== 25, // never send the password in clear text
    auth: configured(user) ? { user, pass: process.env.SMTP_PASSWORD ?? "" } : undefined,
    pool: true,
    maxConnections: 3,
    maxMessages: 100,
    rateDelta: 1_000,
    rateLimit: 5, // messages per second across the pool
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });
  return smtpTransport;
}

/**
 * Transactional e-mail port. Callers schedule it with `after()`, so delivery never blocks the request.
 *
 * Without a configured provider nothing is sent and nothing throws:
 * - development prints the plain-text body (links included) to the console;
 * - production logs only recipient + subject — bodies may carry one-time links (password reset)
 *   and must never land in server logs.
 */
export async function sendEmail({ to, subject, react }: EmailMessage): Promise<void> {
  const via = provider();
  if (!via) {
    if (process.env.NODE_ENV === "production") {
      warnOnce("email", "Neither SMTP_HOST nor RESEND_API_KEY is set — transactional e-mails are skipped.");
      console.info(`[email:skipped] → ${maskEmail(to)} · ${subject}`);
      return;
    }
    const text = await render(react, { plainText: true });
    console.info(`[email:dev] → ${to} · ${subject}\n${text}\n[/email:dev]`);
    return;
  }

  const from = fromAddress();
  if (via === "smtp") {
    const [html, text] = await Promise.all([render(react), render(react, { plainText: true })]);
    try {
      await (await getSmtpTransport()).sendMail({ from, to, subject, html, text });
    } catch (error) {
      // Typical causes: wrong SMTP_USER/SMTP_PASSWORD, a port/TLS mismatch, or EMAIL_FROM not allowed for that mailbox.
      // Masked: these messages reach the server log and audit entries, and SMTP replies often quote the recipient.
      const detail = maskEmailsIn(error instanceof Error ? `${error.name}: ${error.message}` : String(error));
      throw new Error(`SMTP server ${process.env.SMTP_HOST} rejected the message from ${bareFrom(from)}: ${detail}`);
    }
    return;
  }

  resendClient ??= new Resend(process.env.RESEND_API_KEY);
  // fetch has no deadline of its own: a hanging API would hold the request (or the invite batch) open.
  const { error } = await withTimeout(resendClient.emails.send({ from, to, subject, react }), RESEND_TIMEOUT_MS, "Resend");
  // Typical causes: the sender domain (EMAIL_FROM) is not verified in Resend, or the key is restricted/revoked.
  if (error) throw new Error(`Resend rejected the message from ${bareFrom(from)}: ${maskEmailsIn(`${error.name}: ${error.message}`)}`);
}

/** Absolute URL for links inside e-mails. */
export const appUrl = (path: string) => new URL(path, appBaseUrl()).toString();

/** Whether e-mails actually leave the server (SMTP or Resend is configured). */
export const emailDeliveryConfigured = () => provider() !== null;

/** True where sendEmail() drops messages without a trace for the user: production without a provider. */
export const emailDeliverySkipped = () => process.env.NODE_ENV === "production" && !emailDeliveryConfigured();
