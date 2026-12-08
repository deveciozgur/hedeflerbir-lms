import { describe, expect, it } from "vitest";
import { retentionRate } from "./analytics";

describe("retentionRate", () => {
  const since = new Date("2026-12-01T00:00:00Z");
  const at = new Date("2026-12-05T00:00:00Z");

  it("counts each current participant once", () => {
    const events = [
      { userId: "a", at },
      { userId: "a", at },
      { userId: "b", at: new Date("2026-11-20T00:00:00Z") },
    ];
    expect(retentionRate(events, new Set(["a", "b"]), since)).toBe(50);
  });

  it("ignores suspended or former participants, so it never passes 100%", () => {
    const events = [
      { userId: "a", at },
      { userId: "suspended", at },
    ];
    expect(retentionRate(events, new Set(["a"]), since)).toBe(100);
  });

  it("is null without participants", () => {
    expect(retentionRate([], new Set(), since)).toBeNull();
  });
});
