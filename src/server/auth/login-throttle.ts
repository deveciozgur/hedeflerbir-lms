import "server-only";
import { clientIpFrom, createLoginThrottle, forwardedDiagnostics, parseTrustedHops, type LoginThrottle } from "@/modules/identity/domain/login-throttle";

// One store per process; kept on globalThis so dev hot reloads don't reset it.
const globalForThrottle = globalThis as unknown as { loginThrottle?: LoginThrottle };

export const loginThrottle: LoginThrottle = (globalForThrottle.loginThrottle ??= createLoginThrottle());

/** Client IP from the proxy headers (Hostinger: its CDN, then a reverse proxy), or null if unknown. */
export function clientIp(request: { headers: Headers } | undefined): string | null {
  return clientIpFrom(
    { forwardedFor: request?.headers.get("x-forwarded-for"), realIp: request?.headers.get("x-real-ip") },
    parseTrustedHops(process.env.TRUSTED_PROXY_HOPS),
  );
}

/** The proxy-chain shape (entry count, header positions; never addresses), logged to find the right `TRUSTED_PROXY_HOPS`. */
export function forwardedShape(request: { headers: Headers } | undefined) {
  return forwardedDiagnostics((name) => request?.headers.get(name));
}
