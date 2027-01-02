import { describe, expect, it } from "vitest";
import { securityHeaderRules } from "./security-headers";

describe("securityHeaderRules", () => {
  it("opens only the inline submission preview, after the rules that close everything", () => {
    const rules = securityHeaderRules(false);
    const valuesOf = (rule: (typeof rules)[number]) => rule.headers.filter((h) => h.key === "X-Frame-Options" || h.key === "Content-Security-Policy").map((h) => h.value);
    const open = rules.filter((rule) => valuesOf(rule).some((v) => v === "SAMEORIGIN" || v.includes("frame-ancestors 'self'")));

    expect(open).toHaveLength(1);
    expect(open[0]).toBe(rules.at(-1)); // the last matching rule wins
    expect(open[0]).toMatchObject({ source: "/api/files/submissions/:submissionId", has: [{ type: "query", key: "inline", value: "1" }] });
    expect(valuesOf(open[0]!)).toHaveLength(2); // both headers, or the browser still refuses
  });
});
