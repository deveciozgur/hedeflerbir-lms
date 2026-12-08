import { redirect } from "next/navigation";
import { signOut } from "@/server/auth";
import { getSessionUser } from "@/server/auth/guards";
import { homeFor } from "@/modules/identity/domain/access-policy";
import { PORTAL_LOGIN_PATH } from "@/modules/identity/domain/role";

/**
 * Clears a session the guards have already rejected (suspended account, changed role or password).
 * A GET anyone can trigger (a link, an <img> on another site), so it never ends a valid session: people sign
 * out through signOutAction (a POST server action) in the user menu and the command palette.
 */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (user) redirect(homeFor(user.role));

  const params = new URL(request.url).searchParams;
  const login = PORTAL_LOGIN_PATH[params.get("portal") === "expert" ? "expert" : "student"];
  await signOut({ redirectTo: params.get("reason") === "suspended" ? `${login}?suspended=1` : login });
}
