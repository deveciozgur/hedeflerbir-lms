import { describe, expect, it } from "vitest";
import { canAccessArea, homeFor, resolveAccess, safeCallbackPath } from "./access-policy";

describe("resolveAccess", () => {
  it("sends anonymous visitors to the right portal with a callback", () => {
    expect(resolveAccess("/dashboard", undefined)).toEqual({ type: "redirect", to: "/login?callbackUrl=%2Fdashboard" });
    expect(resolveAccess("/instructor/students", undefined)).toEqual({
      type: "redirect",
      to: "/expert-login?callbackUrl=%2Finstructor%2Fstudents",
    });
    expect(resolveAccess("/admin", undefined)).toEqual({ type: "redirect", to: "/login?callbackUrl=%2Fadmin" });
  });

  it("keeps each role inside its own area", () => {
    expect(resolveAccess("/admin/users", "STUDENT")).toEqual({ type: "redirect", to: "/dashboard" });
    expect(resolveAccess("/dashboard", "MENTOR")).toEqual({ type: "redirect", to: "/mentor" });
    expect(resolveAccess("/instructor", "MENTOR")).toEqual({ type: "redirect", to: "/mentor" });
    expect(resolveAccess("/admin/users", "ADMIN")).toEqual({ type: "allow" });
    expect(resolveAccess("/mentor/appointments", "MENTOR")).toEqual({ type: "allow" });
  });

  it("does not confuse /mentors and /instructors (student pages) with the expert areas", () => {
    expect(resolveAccess("/mentors", "STUDENT")).toEqual({ type: "allow" });
    expect(resolveAccess("/instructors/abc", "STUDENT")).toEqual({ type: "allow" });
    expect(resolveAccess("/mentors", "MENTOR")).toEqual({ type: "redirect", to: "/mentor" });
  });

  it("bounces signed-in users off the login pages and routes /", () => {
    expect(resolveAccess("/login", "ADMIN")).toEqual({ type: "redirect", to: "/admin" });
    expect(resolveAccess("/expert-login", undefined)).toEqual({ type: "allow" });
    expect(resolveAccess("/", undefined)).toEqual({ type: "redirect", to: "/login" });
    expect(resolveAccess("/", "INSTRUCTOR")).toEqual({ type: "redirect", to: "/instructor" });
  });

  it("leaves public routes open", () => {
    expect(resolveAccess("/verify/ABC123", undefined)).toEqual({ type: "allow" });
    // The KVKK notice: read from an invitation e-mail before the first login, and from the user menu after it.
    expect(resolveAccess("/kvkk", undefined)).toEqual({ type: "allow" });
    expect(resolveAccess("/kvkk", "STUDENT")).toEqual({ type: "allow" });
    expect(resolveAccess("/kvkk", "ADMIN")).toEqual({ type: "allow" });
  });
});

describe("homeFor / canAccessArea", () => {
  it("maps roles to their home and areas", () => {
    expect(homeFor("STUDENT")).toBe("/dashboard");
    expect(canAccessArea("admin", "ADMIN")).toBe(true);
    expect(canAccessArea("admin", "INSTRUCTOR")).toBe(false);
  });
});

describe("safeCallbackPath", () => {
  it("keeps same-origin paths with their query and hash", () => {
    expect(safeCallbackPath("/dashboard")).toBe("/dashboard");
    expect(safeCallbackPath("/trainings/abc?tab=odev#yukle")).toBe("/trainings/abc?tab=odev#yukle");
  });

  it("rejects anything that resolves to another host", () => {
    const backslash = "/" + String.fromCharCode(92) + "evil.example/dashboard";
    expect(safeCallbackPath(backslash)).toBeNull();
    expect(safeCallbackPath("//evil.example/dashboard")).toBeNull();
    expect(safeCallbackPath("/	/evil.example")).toBeNull();
    expect(safeCallbackPath("https://evil.example/dashboard")).toBeNull();
    expect(safeCallbackPath("javascript:alert(1)")).toBeNull();
  });

  it("rejects empty and relative values", () => {
    expect(safeCallbackPath(undefined)).toBeNull();
    expect(safeCallbackPath("")).toBeNull();
    expect(safeCallbackPath("dashboard")).toBeNull();
  });
});
