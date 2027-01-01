import { describe, expect, it } from "vitest";
import { KVKK_UNREAD_MESSAGE, credentialsSchema, loginSchema } from "./credentials";

describe("credentialsSchema", () => {
  it("trims and lower-cases the e-mail before validating it (mobile keyboards add a trailing space)", () => {
    const parsed = credentialsSchema.safeParse({ email: " Ayse@Ornek.com ", password: "12345678" });
    expect(parsed.success && parsed.data.email).toBe("ayse@ornek.com");
  });

  it("rejects an invalid e-mail with the Turkish message", () => {
    const parsed = credentialsSchema.safeParse({ email: "ayse", password: "12345678" });
    expect(parsed.error?.issues[0]?.message).toBe("Geçerli bir e-posta adresi girin.");
  });

  it("requires the 'I have read the KVKK notice' box on the login form, without asking for consent", () => {
    const unticked = loginSchema.safeParse({ email: "a@ornek.com", password: "12345678", kvkkConsent: false });
    expect(unticked.success).toBe(false);
    expect(unticked.error?.issues[0]?.message).toBe(KVKK_UNREAD_MESSAGE);
    expect(KVKK_UNREAD_MESSAGE).toContain("okuduğunu");
    expect(KVKK_UNREAD_MESSAGE.toLocaleLowerCase("tr")).not.toContain("rıza");
    expect(loginSchema.safeParse({ email: "a@ornek.com", password: "12345678", kvkkConsent: true }).success).toBe(true);
  });
});
