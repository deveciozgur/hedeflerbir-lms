import { PORTAL_LOGIN_PATH, type Portal, type Role } from "./role";

/**
 * Route-level RBAC. Pure function — consumed by the proxy (src/proxy.ts) and server guards (node).
 */

interface AreaPolicy {
  prefixes: readonly string[];
  roles: readonly Role[];
  portal: Portal;
  home: string;
}

const AREAS = {
  student: {
    prefixes: ["/dashboard", "/trainings", "/courses", "/assignments", "/team", "/participants", "/profile", "/instructors", "/mentors", "/messages"],
    roles: ["STUDENT"],
    portal: "student",
    home: "/dashboard",
  },
  instructor: { prefixes: ["/instructor"], roles: ["INSTRUCTOR"], portal: "expert", home: "/instructor" },
  mentor: { prefixes: ["/mentor"], roles: ["MENTOR"], portal: "expert", home: "/mentor" },
  admin: { prefixes: ["/admin"], roles: ["ADMIN"], portal: "student", home: "/admin" },
} as const satisfies Record<string, AreaPolicy>;

export type Area = keyof typeof AREAS;

const HOME_BY_ROLE: Record<Role, string> = {
  STUDENT: AREAS.student.home,
  INSTRUCTOR: AREAS.instructor.home,
  MENTOR: AREAS.mentor.home,
  ADMIN: AREAS.admin.home,
};

/** Smart dynamic routing: where a role lands after authentication. */
export const homeFor = (role: Role): string => HOME_BY_ROLE[role];

const PROFILE_BY_ROLE: Record<Role, string> = {
  STUDENT: "/profile",
  INSTRUCTOR: "/instructor/profile",
  MENTOR: "/mentor/profile",
  ADMIN: "/admin/profile",
};

/** The role's profile page, where the password form (`#sifre`) lives. */
export const profileFor = (role: Role): string => PROFILE_BY_ROLE[role];

const AUTH_PAGES = new Set(Object.values(PORTAL_LOGIN_PATH));

const matchesPrefix = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

const findArea = (pathname: string): AreaPolicy | undefined =>
  Object.values(AREAS).find((area: AreaPolicy) => area.prefixes.some((p) => matchesPrefix(pathname, p)));

export type AccessDecision = { type: "allow" } | { type: "redirect"; to: string };

const allow: AccessDecision = { type: "allow" };
const redirect = (to: string): AccessDecision => ({ type: "redirect", to });

export function resolveAccess(pathname: string, role: Role | undefined): AccessDecision {
  if (AUTH_PAGES.has(pathname)) return role ? redirect(homeFor(role)) : allow;
  if (pathname === "/") return redirect(role ? homeFor(role) : PORTAL_LOGIN_PATH.student);

  const area = findArea(pathname);
  if (!area) return allow;

  if (!role) {
    const login = PORTAL_LOGIN_PATH[area.portal];
    return redirect(`${login}?callbackUrl=${encodeURIComponent(pathname)}`);
  }

  return area.roles.includes(role) ? allow : redirect(homeFor(role));
}

const PROBE_ORIGIN = "http://app.invalid";

/**
 * The same-origin path in an untrusted `callbackUrl`, or null. Resolved the way a browser resolves it, then the
 * origin is compared: string checks miss inputs like "/\evil.example" (a backslash counts as a slash, so that
 * is another host). Returns the normalised path, never the raw input.
 */
export function safeCallbackPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(value, PROBE_ORIGIN);
  } catch {
    return null;
  }
  return url.origin === PROBE_ORIGIN ? `${url.pathname}${url.search}${url.hash}` : null;
}

export const canAccessArea = (area: Area, role: Role): boolean =>
  (AREAS[area].roles as readonly Role[]).includes(role);
