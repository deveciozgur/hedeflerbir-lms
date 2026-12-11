/**
 * Same-origin check for route handlers that change state (server actions get this from Next.js; a route
 * handler has to do it itself). Pure: takes the raw header values so it can be tested without a Request.
 *
 * - `forwardedHost` wins over `host` (behind a proxy). A proxy chain can send "a.example, b.example":
 *   the first entry is the host the browser asked for.
 * - Hosts are compared case-insensitively (DNS names are; a proxy may forward "App.Example").
 * - An `origin` of "null" (sandboxed frames, some redirects), a malformed one or a missing one is rejected.
 */
export function isSameOrigin(headers: { origin: string | null; host: string | null; forwardedHost?: string | null }): boolean {
  const host = (headers.forwardedHost ?? headers.host)?.split(",")[0]?.trim().toLowerCase() || null;
  let originHost: string | null = null;
  try {
    originHost = headers.origin ? new URL(headers.origin).host.toLowerCase() : null;
  } catch {
    originHost = null;
  }
  return Boolean(originHost && host && originHost === host);
}
