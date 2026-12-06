import { describe, expect, it } from "vitest";
import { MAX_SUBMISSION_BYTES, allowedExtensions, previewOf, sanitizeFileName, validateSubmissionFile } from "./file-policy";

describe("validateSubmissionFile", () => {
  it("accepts platform file types within the size limit", () => {
    expect(validateSubmissionFile({ name: "rapor.PDF", size: 1000 })).toBeNull();
    expect(validateSubmissionFile({ name: "rapor.pdf", size: MAX_SUBMISSION_BYTES })).toBeNull();
  });

  it("rejects empty, oversized and unsupported files", () => {
    expect(validateSubmissionFile({ name: "a.pdf", size: 0 })).toMatch(/boş/);
    expect(validateSubmissionFile({ name: "a.pdf", size: MAX_SUBMISSION_BYTES + 1 })).toMatch(/20 MB/);
    expect(validateSubmissionFile({ name: "virus.exe", size: 10 })).toMatch(/desteklenmiyor/);
    expect(validateSubmissionFile({ name: "sayfa.html", size: 10 })).not.toBeNull();
  });

  it("honours a per-assignment whitelist and ignores unknown types in it", () => {
    expect(validateSubmissionFile({ name: "a.zip", size: 10 }, ["pdf"])).toMatch(/PDF/);
    expect(allowedExtensions(["PDF", "exe"])).toEqual([".pdf"]);
    expect(allowedExtensions(["exe"]).length).toBeGreaterThan(1);
  });
});

describe("sanitizeFileName / previewOf", () => {
  it("strips paths and Turkish characters but keeps the extension", () => {
    expect(sanitizeFileName("Ödev Raporu (son).pdf")).toBe("Odev-Raporu-son.pdf");
    expect(sanitizeFileName("../../etc/passwd")).toBe("etc-passwd");
    expect(sanitizeFileName("ışık.png")).toBe("isik.png");
    expect(sanitizeFileName(".pdf")).toBe("dosya.pdf");
  });

  it("previews only PDFs and raster images", () => {
    expect(previewOf("a.pdf")?.kind).toBe("pdf");
    expect(previewOf("a.JPG")?.contentType).toBe("image/jpeg");
    expect(previewOf("a.svg")).toBeNull();
    expect(previewOf(null)).toBeNull();
  });
});
