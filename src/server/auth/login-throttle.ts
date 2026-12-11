import "server-only";
import { clientIpFrom, createLoginThrottle, forwardedChain, parseTrustedHops, type LoginThrottle } from "@/modules/identity/domain/login-throttle";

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

/** How many `X-Forwarded-For` entries arrived: logged (never the addresses) to find the right `TRUSTED_PROXY_HOPS`. */
export function forwardedHopCount(request: { headers: Headers } | undefined): number {
  return forwardedChain(request?.headers.get("x-forwarded-for")).length;
}
