import { describe, expect, it } from "vitest";
import { credentialsSchema, loginSchema } from "./credentials";

describe("credentialsSchema", () => {
  it("trims and lower-cases the e-mail before validating it (mobile keyboards add a trailing space)", () => {
    const parsed = credentialsSchema.safeParse({ email: " Ayse@Ornek.com ", password: "12345678" });
    expect(parsed.success && parsed.data.email).toBe("ayse@ornek.com");
  });

  it("rejects an invalid e-mail with the Turkish message", () => {
    const parsed = credentialsSchema.safeParse({ email: "ayse", password: "12345678" });
    expect(parsed.error?.issues[0]?.message).toBe("Geçerli bir e-posta adresi girin.");
  });

  it("requires the KVKK consent on the login form", () => {
    expect(loginSchema.safeParse({ email: "a@ornek.com", password: "12345678", kvkkConsent: false }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@ornek.com", password: "12345678", kvkkConsent: true }).success).toBe(true);
  });
});
