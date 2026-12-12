import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { KVKK_NOTICE } from "@/modules/identity/domain/kvkk";
import { createUser, TEST_PASSWORD } from "./support/factories";
import { authorize } from "./support/session";

const login = (email: string, overrides: Record<string, unknown> = {}, ip?: string) =>
  authorize({ email, password: TEST_PASSWORD, portal: "student", kvkkConsent: "true", ...overrides }, ip);

/** The CredentialsSignin `code` authorize() threw, or "returned" when it resolved. */
const outcome = (promise: Promise<unknown>) =>
  promise.then(
    (user) => (user ? "ok" : "rejected"),
    (error: unknown) => (error as { code?: string }).code ?? String(error),
  );

const audits = (action: string, actorEmail: string) => db.auditLog.findMany({ where: { action, actorEmail }, select: { metadata: true } });

describe("authorize()", () => {
  it("signs in with the right password and records KVKK consent", async () => {
    const student = await createUser();
    const user = await login(student.email.toUpperCase());
    expect(user).toMatchObject({ id: student.id, role: "STUDENT", sessionVersion: 0 });

    const saved = await db.user.findUniqueOrThrow({ where: { id: student.id } });
    expect(saved.kvkkConsentVersion).toBe(KVKK_NOTICE.version);
    expect(saved.kvkkFirstConsentAt).not.toBeNull();
    expect(await audits("auth.login_success", student.email)).toHaveLength(1);
  });

  it("replaces a legacy bcrypt hash with scrypt on the first successful login", async () => {
    const student = await createUser(); // factories hash with bcrypt, like accounts created before scrypt
    expect((await db.user.findUniqueOrThrow({ where: { id: student.id } })).passwordHash).toMatch(/^\$2[aby]\$/);
    expect(await outcome(login(student.email, { password: "wrong-password" }))).toBe("rejected");
    expect((await db.user.findUniqueOrThrow({ where: { id: student.id } })).passwordHash).toMatch(/^\$2[aby]\$/);

    expect(await outcome(login(student.email))).toBe("ok");
    expect((await db.user.findUniqueOrThrow({ where: { id: student.id } })).passwordHash).toMatch(/^\$scrypt\$/);
    expect(await outcome(login(student.email))).toBe("ok");
  });

  it("refuses without the KVKK consent box, before touching the account", async () => {
    const student = await createUser();
    expect(await outcome(login(student.email, { kvkkConsent: "false" }))).toBe("kvkk_required");
    expect((await db.user.findUniqueOrThrow({ where: { id: student.id } })).kvkkConsentAt).toBeNull();
  });

  it("keeps instructors and mentors on the expert portal, participants and admins on /login", async () => {
    const mentor = await createUser({ role: "MENTOR" });
    const admin = await createUser({ role: "ADMIN" });
    expect(await outcome(login(mentor.email))).toBe("portal_mismatch");
    expect(await outcome(login(mentor.email, { portal: "expert" }))).toBe("ok");
    expect(await outcome(login(admin.email, { portal: "expert" }))).toBe("portal_mismatch");
    expect(await outcome(login(admin.email))).toBe("ok");
  });

  it("refuses a suspended account even with the right password", async () => {
    const student = await createUser({ isActive: false });
    expect(await outcome(login(student.email))).toBe("inactive_account");
  });

  it("rejects a wrong password and an invited account without a password", async () => {
    const student = await createUser();
    const invited = await createUser({ withPassword: false });
    expect(await outcome(login(student.email, { password: "wrong-password" }))).toBe("rejected");
    expect(await outcome(login(invited.email))).toBe("rejected");
    expect((await audits("auth.login_failed", invited.email))[0]?.metadata).toMatchObject({ reason: "no_password" });
  });

  it("audits an unknown e-mail only in masked form", async () => {
    expect(await outcome(login("nobody-here@example.com"))).toBe("rejected");
    expect(await db.auditLog.count({ where: { actorEmail: "nobody-here@example.com" } })).toBe(0);
    expect(await db.auditLog.count({ where: { action: "auth.login_failed", actorEmail: "n***@example.com" } })).toBe(1);
  });

  it("counts parallel wrong passwords before bcrypt: exactly 10 per e-mail and IP get through", async () => {
    const student = await createUser();
    const ip = "198.51.100.7";
    const results = await Promise.all(Array.from({ length: 25 }, () => outcome(login(student.email, { password: "wrong-password" }, ip))));
    expect(results.filter((r) => r === "rejected")).toHaveLength(10);
    expect(results.filter((r) => r === "rate_limited")).toHaveLength(15);
    expect(await audits("auth.login_failed", student.email)).toHaveLength(10);
    expect((await audits("auth.login_locked", student.email))[0]?.metadata).toMatchObject({ by: "email_ip" });

    // Locked from that address, even with the right password; the owner can still sign in from elsewhere.
    expect(await outcome(login(student.email, {}, ip))).toBe("rate_limited");
    expect(await outcome(login(student.email, {}, "192.0.2.44"))).toBe("ok");
  });

  it("a password-change re-sign-in records no new consent and needs one for the current notice", async () => {
    const student = await createUser();
    await login(student.email);
    const before = await db.user.findUniqueOrThrow({ where: { id: student.id } });

    expect(await outcome(login(student.email, { kvkkConsent: "existing" }, "192.0.2.80"))).toBe("ok");
    const after = await db.user.findUniqueOrThrow({ where: { id: student.id } });
    expect(after.kvkkConsentAt).toEqual(before.kvkkConsentAt);

    // A notice version the account never accepted: the re-sign-in fails, the user logs in again with the box.
    await db.user.update({ where: { id: student.id }, data: { kvkkConsentVersion: "eski-surum" } });
    expect(await outcome(login(student.email, { kvkkConsent: "existing" }, "192.0.2.81"))).toBe("kvkk_required");
    const fresh = await createUser();
    expect(await outcome(login(fresh.email, { kvkkConsent: "existing" }, "192.0.2.82"))).toBe("kvkk_required");
  });
});
