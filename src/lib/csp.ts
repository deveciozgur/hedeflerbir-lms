/**
 * Content-Security-Policy. Pages get a per-request nonce from the proxy: Next.js adds it to its own scripts
 * and next-themes to its theme script, and 'strict-dynamic' lets those load the rest, so no inline script runs
 * without it. Route handlers (no HTML) keep the policy without a nonce. Styles stay 'unsafe-inline' (components
 * set inline styles). Dev also needs eval and websockets for Fast Refresh. R2 serves avatars/submissions through
 * presigned redirects; recordings may be any https video file and YouTube/Vimeo links are embedded.
 * Nothing may be framed, except responses that our own pages show in a frame (`frameable`: submission previews).
 */
const R2 = "https://*.r2.cloudflarestorage.com";

export function contentSecurityPolicy({ nonce, dev, frameable = false }: { nonce?: string; dev: boolean; frameable?: boolean }): string {
  const scripts = nonce ? `'self' 'nonce-${nonce}' 'strict-dynamic'` : "'self' 'unsafe-inline'";
  return [
    "default-src 'self'",
    `script-src ${scripts}${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${R2}`,
    "font-src 'self'",
    "media-src 'self' https:",
    `frame-src 'self' ${R2} https://www.youtube-nocookie.com https://player.vimeo.com`,
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameable ? "'self'" : "'none'"}`,
  ].join("; ");
}

/** A fresh nonce: 128 random bits, base64 (works in the Edge runtime, where Buffer doesn't exist). */
export const createNonce = (): string => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
