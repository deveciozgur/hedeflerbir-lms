import { describe, expect, it } from "vitest";
import { archivedFileName, confirmsName, erasedEmail, eraseRefusal, renderPersonData, scrubJson } from "./person-data";

const target = { role: "STUDENT", isActive: false, erasedAt: null, name: "Işıl", surname: "Çınar" };

describe("erasing a person", () => {
  it("needs a suspended participant, no open session and the exact name", () => {
    expect(eraseRefusal(target, "Işıl Çınar", 0)).toBeNull();
    expect(eraseRefusal({ ...target, isActive: true }, "Işıl Çınar", 0)).toContain("askıya al");
    expect(eraseRefusal({ ...target, role: "MENTOR" }, "Işıl Çınar", 0)).toContain("katılımcı");
    expect(eraseRefusal({ ...target, erasedAt: new Date() }, "Işıl Çınar", 0)).toContain("zaten");
    expect(eraseRefusal(target, "Işıl Çınar", 1)).toContain("seans");
    expect(eraseRefusal(target, "Işıl", 0)).toContain("aynı değil");
    expect(eraseRefusal(target, "", 0)).toContain("aynı değil");
  });

  it("compares names in Turkish, ignoring case and spaces", () => {
    expect(confirmsName("  IŞIL   ÇINAR ", target)).toBe(true);
    expect(confirmsName("isil cinar", target)).toBe(false);
  });

  it("gives every erased account its own address that can't receive mail", () => {
    expect(erasedEmail("a1")).toBe("silindi-a1@silinmis.invalid");
    expect(erasedEmail("a1")).not.toBe(erasedEmail("a2"));
  });

  it("scrubs the e-mail and name from nested audit metadata and keeps the rest", () => {
    const needles = ["isil@ornek.com", "Işıl Çınar"];
    expect(scrubJson({ email: "Isil@Ornek.com", role: "STUDENT", n: 3, list: ["Talep: IŞIL ÇINAR", "x"], ok: true, none: null }, needles)).toEqual({
      email: "[silindi]", role: "STUDENT", n: 3, list: ["[silindi]", "x"], ok: true, none: null,
    });
  });
});

describe("the download", () => {
  it("renders records as readable lines and says when a section is empty", () => {
    const text = renderPersonData({ Hesap: { Ad: "Işıl", Takım: null }, Rozetler: [] }, "Döküm");
    expect(text).toContain("== Hesap ==\r\nAd: Işıl\r\nTakım: -");
    expect(text).toContain("== Rozetler ==\r\nKayıt yok.");
  });

  it("keeps uploads apart and free of path characters", () => {
    expect(archivedFileName(1, "../../etc/rapor:1.pdf")).toBe("dosyalar/01-.._.._etc_rapor_1.pdf");
    expect(archivedFileName(2, "rapor.pdf")).not.toBe(archivedFileName(3, "rapor.pdf"));
  });
});
