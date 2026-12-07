import { describe, expect, it } from "vitest";
import { repeatedBriefIds } from "./team-brief";

const row = (id: string, name: string | null, contactEmail = `${id}@x.com`) => ({ id, team: { name, contactEmail } });

describe("repeatedBriefIds", () => {
  it("keeps the first session of each team expanded", () => {
    const ids = repeatedBriefIds([row("a", "Atlas"), row("b", "Nova"), row("c", "Atlas"), row("d", "Atlas")]);
    expect([...ids]).toEqual(["c", "d"]);
  });

  it("groups teamless (1:1) sessions by their contact", () => {
    const ids = repeatedBriefIds([row("a", null, "ali@x.com"), row("b", null, "ali@x.com"), row("c", null, "veli@x.com")]);
    expect([...ids]).toEqual(["b"]);
  });

  it("returns an empty set for an empty list", () => {
    expect(repeatedBriefIds([]).size).toBe(0);
  });
});
