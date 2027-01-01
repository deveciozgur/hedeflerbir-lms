import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/server/auth/auth.config";
import { resolveAccess } from "@/modules/identity/domain/access-policy";
import { contentSecurityPolicy, createNonce } from "@/lib/csp";

const dev = process.env.NODE_ENV !== "production";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const decision = resolveAccess(req.nextUrl.pathname, req.auth?.user?.role);
  if (decision.type === "redirect") return NextResponse.redirect(new URL(decision.to, req.nextUrl));

  // Per-request nonce: Next.js reads it from the request's CSP header and adds it to its scripts; the root
  // layout passes `x-nonce` to next-themes.
  const nonce = createNonce();
  const csp = contentSecurityPolicy({ nonce, dev });
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
});

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.[\\w]+$).*)"],
};
