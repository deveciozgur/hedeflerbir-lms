import { describe, expect, it } from "vitest";
import { strongPassword } from "@/modules/identity/domain/password";
import { adminPasswordResetSchema, generateTemporaryPassword } from "./user-admin";

describe("generateTemporaryPassword", () => {
  it("returns 14 unambiguous characters with upper, lower and a digit", () => {
    for (let i = 0; i < 500; i++) {
      const pw = generateTemporaryPassword();
      expect(pw).toHaveLength(14);
      expect(pw).not.toMatch(/[0O1lI]/);
      expect(pw).toMatch(/[A-Z]/);
      expect(pw).toMatch(/[a-z]/);
      expect(pw).toMatch(/\d/);
      expect(strongPassword.safeParse(pw).success).toBe(true);
    }
  });

  it("does not repeat", () => {
    const seen = new Set(Array.from({ length: 200 }, () => generateTemporaryPassword()));
    expect(seen.size).toBe(200);
  });
});

describe("adminPasswordResetSchema", () => {
  it("accepts an empty or missing password (generate one)", () => {
    expect(adminPasswordResetSchema.safeParse({ userId: "u1" }).success).toBe(true);
    expect(adminPasswordResetSchema.safeParse({ userId: "u1", password: "" }).success).toBe(true);
  });

  it("applies the normal password rules to an admin-chosen password", () => {
    expect(adminPasswordResetSchema.safeParse({ userId: "u1", password: "kisa1" }).success).toBe(false);
    expect(adminPasswordResetSchema.safeParse({ userId: "u1", password: "yalnizcaharf" }).success).toBe(false);
    expect(adminPasswordResetSchema.safeParse({ userId: "u1", password: "Gecici2026Sifre" }).success).toBe(true);
  });

  it("requires a user", () => {
    expect(adminPasswordResetSchema.safeParse({ userId: "" }).success).toBe(false);
  });
});
