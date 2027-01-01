import { describe, expect, it } from "vitest";
import { KVKK_CONTACT_EMAIL, KVKK_NOTICE, KVKK_PAGE_PATH } from "./kvkk";
import { KVKK_SECTIONS } from "./kvkk-notice";
import { RETENTION_CATEGORIES } from "./retention";

const textOf = (titlePart: string) => {
  const section = KVKK_SECTIONS.find((s) => s.title.includes(titlePart));
  if (!section) throw new Error(`no section "${titlePart}"`);
  return section.blocks.map((b) => (b.kind === "p" ? b.text : b.items.join("\n"))).join("\n");
};
const ALL = KVKK_SECTIONS.map((s) => `${s.title}\n${textOf(s.title)}`).join("\n");

describe("KVKK notice (version 2027-01-01)", () => {
  it("carries the bumped version and a public page path", () => {
    expect(KVKK_NOTICE).toEqual({ version: "2027-01-01", label: "1 Ocak 2027" });
    expect(KVKK_PAGE_PATH).toBe("/kvkk");
  });

  it("numbers its sections 1 to 12 in order", () => {
    expect(KVKK_SECTIONS.map((s) => s.title.split(".")[0])).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1)));
  });

  it("bases processing on the contract and does not ask for explicit consent to log in", () => {
    const basis = textOf("hukuki sebebi");
    expect(basis).toContain("sözleşmenin kurulması ve ifasıyla");
    expect(basis).toContain("m. 5/2-c");
    expect(basis).toContain("açık rızanız istenmez");
    expect(ALL).not.toContain("açık rızanızın bulunması");
  });

  it("names the infrastructure providers", () => {
    const transfers = textOf("aktarılması");
    expect(transfers).toContain("Supabase");
    expect(transfers).toContain("Hostinger");
  });

  it("discloses that administrators can read messages", () => {
    expect(textOf("Platform içi mesajlar")).toMatch(/yöneticileri.*mesajları görüntüleyebilir/s);
  });

  it("no longer lists a phone number and describes the IP address as unrecorded", () => {
    expect(ALL.toLocaleLowerCase("tr")).not.toContain("telefon");
    expect(textOf("İşlenen kişisel veriler")).toContain("IP adresiniz yalnızca hatalı giriş denemelerini sınırlamak için, kaydedilmeden");
  });

  it("states every retention period, when the clock starts and what happens after", () => {
    const retention = textOf("saklanma süresi");
    for (const { label, years } of RETENTION_CATEGORIES) expect(retention).toContain(`${label}: ${years} yıl.`);
    expect(retention).toContain("son canlı eğitiminin tarihinde başlar");
    expect(retention).toContain("anonim hâle getirilir");
  });

  it("gives the application address and the 18+ statement", () => {
    expect(KVKK_CONTACT_EMAIL).toBe("info@hedeflerbir.com");
    expect(textOf("Başvuru yöntemi")).toContain(KVKK_CONTACT_EMAIL);
    expect(textOf("Veri sorumlusunun kimliği")).toContain("18 yaşını doldurmuş");
  });

  it("leaves the transfers-abroad section as it was (waiting for the lawyer)", () => {
    expect(textOf("yurt dışına aktarılması")).toContain("yurt dışına aktarılması söz konusu olabilir");
  });
});
