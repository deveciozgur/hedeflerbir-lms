import { describe, expect, it } from "vitest";
import { MAX_IMPORT_ROWS, parseUserCsv } from "./user-import";

describe("parseUserCsv", () => {
  it("reads the Turkish template (BOM, Turkish role labels, empty password = invite)", () => {
    const csv = "﻿ad,soyad,e-posta,rol,sifre\nAyşe,Kaya,ayse.kaya@ornek.com,öğrenci,\nMehmet,Demir,mehmet.demir@ornek.com,eğitmen,\n";
    const result = parseUserCsv(csv);
    expect(result.missingColumns).toEqual([]);
    expect(result.errors).toEqual([]);
    expect(result.rows).toMatchObject([
      { line: 2, name: "Ayşe", email: "ayse.kaya@ornek.com", role: "STUDENT", password: null },
      { line: 3, name: "Mehmet", role: "INSTRUCTOR", password: null },
    ]);
  });

  it("accepts English headers and defaults the role to STUDENT", () => {
    const result = parseUserCsv("First Name,Last Name,Email\nJane,Doe,jane@example.com\n");
    expect(result.rows).toMatchObject([{ name: "Jane", surname: "Doe", role: "STUDENT" }]);
  });

  it("tolerates spaces after the commas and upper-case e-mails", () => {
    const result = parseUserCsv("ad, soyad, e-posta\nAyşe, Kaya, Ayse.Kaya@Ornek.com \n");
    expect(result.errors).toEqual([]);
    expect(result.rows).toMatchObject([{ name: "Ayşe", surname: "Kaya", email: "ayse.kaya@ornek.com" }]);
  });

  it("reports missing required columns", () => {
    expect(parseUserCsv("ad,email\nA,a@b.co\n").missingColumns).toEqual(["soyad"]);
  });

  it("isolates bad rows: unknown role, invalid e-mail, duplicate, weak password", () => {
    const csv = [
      "ad,soyad,eposta,rol,sifre",
      "Ali,Bal,a@ornek.com,kral,",
      "Can,Dal,gecersiz,,",
      "Ece,Fil,e@ornek.com,,",
      "Gul,Han,e@ornek.com,,",
      "Ilk,Jale,i@ornek.com,,123",
    ].join("\n");
    const result = parseUserCsv(csv);
    expect(result.rows.map((r) => r.email)).toEqual(["e@ornek.com"]);
    expect(result.errors.map((e) => e.line)).toEqual([2, 3, 5, 6]);
    expect(result.errors[0]?.message).toMatch(/Bilinmeyen rol/);
  });

  it("caps the import at the row limit", () => {
    const lines = Array.from({ length: MAX_IMPORT_ROWS + 5 }, (_, i) => `Ali,Bal,u${i}@ornek.com`);
    const result = parseUserCsv(["ad,soyad,eposta", ...lines].join("\n"));
    expect(result.rows).toHaveLength(MAX_IMPORT_ROWS);
    expect(result.errors.at(-1)?.message).toMatch(/En fazla/);
  });
});
