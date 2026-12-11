import type { Role } from "@/modules/identity/domain/role";

type Authorize = (raw: Record<string, unknown>, request: Request) => Promise<unknown>;

/** The current Auth.js session, as `auth()` returns it, and the config `NextAuth()` was called with. */
export const authState: {
  session: { user: { id: string; role: Role; sessionVersion: number } } | null;
  config: { providers: Array<{ authorize?: Authorize }> } | null;
} = { session: null, config: null };

/** Acts as this user from now on: the JWT claims a real login would have issued. */
export function signInAs(user: { id: string; role: Role; sessionVersion?: number } | null) {
  authState.session = user ? { user: { id: user.id, role: user.role, sessionVersion: user.sessionVersion ?? 0 } } : null;
}

/** The real `authorize()` of the credentials provider (`src/server/auth/index.ts`). */
export async function authorize(raw: Record<string, unknown>, ip = "203.0.113.10"): Promise<unknown> {
  await import("@/server/auth");
  const provider = authState.config?.providers.find((p) => typeof p.authorize === "function");
  if (!provider?.authorize) throw new Error("credentials provider not found");
  return provider.authorize(raw, new Request("http://localhost/api/auth/callback/credentials", { method: "POST", headers: { "x-real-ip": ip } }));
}
