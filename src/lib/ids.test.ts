import { describe, expect, it } from "vitest";
import { recordId } from "./ids";

describe("recordId", () => {
  it("passes plain ids through, trimmed", () => {
    expect(recordId("cmxeqtgyt000j7kdswsp5odim")).toBe("cmxeqtgyt000j7kdswsp5odim");
    expect(recordId("  abc123 ")).toBe("abc123");
  });
  it("turns anything else into an id that matches nothing", () => {
    for (const value of [undefined, null, 42, {}, ["a"], "", "a b", "x".repeat(65), "id'; --"]) expect(recordId(value)).toBe("");
  });
});
