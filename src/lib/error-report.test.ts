import { describe, expect, it } from "vitest";
import { errorReport } from "./error-report";

describe("errorReport", () => {
  it("keeps the digest, route and a short stack, and drops the query string", () => {
    const error = Object.assign(new Error("boom"), { digest: "123456789" });
    const report = errorReport(error, { path: "/admin/users?q=ayse@ornek.com", method: "POST" }, { routePath: "/admin/users", routeType: "action" });
    expect(report).toMatchObject({ event: "request_error", digest: "123456789", name: "Error", message: "boom", method: "POST", path: "/admin/users", routeType: "action" });
    expect(JSON.stringify(report)).not.toContain("ayse@ornek.com");
    expect(report.stack?.length).toBeLessThanOrEqual(8);
  });

  it("handles non-Error values and truncates long messages", () => {
    expect(errorReport("plain", { path: "/", method: "GET" }, {}).message).toBe("plain");
    expect(errorReport(new Error("x".repeat(2000)), { path: "/", method: "GET" }, {}).message).toHaveLength(500);
  });
});
