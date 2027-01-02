import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { getSessionUser, requireRole } from "@/server/auth/guards";
import { createUser } from "./support/factories";
import { redirectOf } from "./support/next";
import { signOutAction } from "@/modules/identity/application/auth.actions";
import { signInAs } from "./support/session";

describe("requireRole / getSessionUser", () => {
  it("sends an anonymous visitor to the participant login", async () => {
    signInAs(null);
    expect(await redirectOf(() => requireRole("STUDENT"))).toBe("/login");
    expect(await getSessionUser()).toBeNull();
  });

  it("lets an active user with the right role through", async () => {
    const student = await createUser();
    signInAs(student);
    await expect(requireRole("STUDENT")).resolves.toMatchObject({ id: student.id, role: "STUDENT" });
  });

  it("sends a user with another role to their own home", async () => {
    const mentor = await createUser({ role: "MENTOR" });
    signInAs(mentor);
    expect(await redirectOf(() => requireRole("ADMIN"))).toBe("/mentor");
  });

  it("revokes a token issued before a password reset (sessionVersion bumped)", async () => {
    const student = await createUser();
    signInAs(student);
    await db.user.update({ where: { id: student.id }, data: { sessionVersion: { increment: 1 } } });
    expect(await redirectOf(() => requireRole("STUDENT"))).toBe("/logout?portal=student");
    expect(await getSessionUser()).toBeNull();
  });

  it("signs a suspended account out with the suspension notice", async () => {
    const instructor = await createUser({ role: "INSTRUCTOR" });
    signInAs(instructor);
    await db.user.update({ where: { id: instructor.id }, data: { isActive: false } });
    expect(await redirectOf(() => requireRole("INSTRUCTOR"))).toBe("/logout?portal=expert&reason=suspended");
  });

  it("revokes a token whose role no longer matches the account", async () => {
    const user = await createUser({ role: "ADMIN" });
    signInAs(user);
    await db.user.update({ where: { id: user.id }, data: { role: "STUDENT" } });
    expect(await redirectOf(() => requireRole("ADMIN", "STUDENT"))).toBe("/logout?portal=student");
  });
});

describe("signOutAction", () => {
  it.each([
    ["STUDENT", "/login"],
    ["ADMIN", "/login"],
    ["INSTRUCTOR", "/expert-login"],
    ["MENTOR", "/expert-login"],
  ] as const)("sends %s back to %s", async (role, path) => {
    signInAs(await createUser({ role }));
    expect(await redirectOf(() => signOutAction())).toBe(path);
  });

  it("falls back to the participant login without a session", async () => {
    signInAs(null);
    expect(await redirectOf(() => signOutAction())).toBe("/login");
  });
});
