import "server-only";
import { createLoginThrottle, type LoginThrottle } from "@/modules/identity/domain/login-throttle";

// One store per process; kept on globalThis so dev hot reloads don't reset it.
const globalForThrottle = globalThis as unknown as { loginThrottle?: LoginThrottle };

export const loginThrottle: LoginThrottle = (globalForThrottle.loginThrottle ??= createLoginThrottle());

/** Client IP from the proxy headers (Hostinger sits behind a reverse proxy), or null if unknown. */
export function clientIp(request: { headers: Headers } | undefined): string | null {
  const forwarded = request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request?.headers.get("x-real-ip")?.trim() || null;
}
