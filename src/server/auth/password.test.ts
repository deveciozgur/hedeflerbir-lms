import { randomBytes, scryptSync } from "node:crypto";
import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import { hashPassword, isLegacyHash, verifyAgainstDummy, verifyPassword } from "./password";

describe("password hashing", () => {
  it("hashes with scrypt and verifies only the right password", async () => {
    const hash = await hashPassword("Doğru-Şifre-2026");
    expect(hash).toMatch(/^\$scrypt\$ln=14,r=8,p=5\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(await verifyPassword("Doğru-Şifre-2026", hash)).toEqual({ valid: true, needsRehash: false });
    expect(await verifyPassword("doğru-şifre-2026", hash)).toEqual({ valid: false, needsRehash: false });
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });

  it("still accepts legacy bcrypt hashes and asks for a rehash", async () => {
    const legacy = bcrypt.hashSync("Eski-Şifre", 4);
    expect(isLegacyHash(legacy)).toBe(true);
    expect(await verifyPassword("Eski-Şifre", legacy)).toEqual({ valid: true, needsRehash: true });
    expect((await verifyPassword("yanlış", legacy)).valid).toBe(false);
  });

  it("asks for a rehash when the scrypt parameters are older", async () => {
    const salt = randomBytes(16);
    const key = scryptSync("parametre", salt, 64, { N: 2 ** 13, r: 8, p: 1 });
    const older = ["$scrypt$ln=13,r=8,p=1", salt.toString("base64"), key.toString("base64")].join("$");
    expect(await verifyPassword("parametre", older)).toEqual({ valid: true, needsRehash: true });
    expect((await verifyPassword("başka", older)).valid).toBe(false);
  });

  it("rejects malformed or unknown hashes", async () => {
    for (const stored of ["", "plain-text", "$scrypt$ln=14,r=8,p=5$abc", "$argon2id$v=19$m=65536,t=3,p=4$x$y"]) {
      expect(await verifyPassword("x", stored)).toEqual({ valid: false, needsRehash: false });
    }
  });

  it("runs a dummy check without throwing", async () => {
    await expect(verifyAgainstDummy("anything")).resolves.toBeUndefined();
  });
});
