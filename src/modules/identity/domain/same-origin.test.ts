import { describe, expect, it } from "vitest";
import { isSameOrigin } from "./same-origin";

describe("isSameOrigin", () => {
  it("accepts an origin whose host matches the Host header", () => {
    expect(isSameOrigin({ origin: "https://app.example", host: "app.example" })).toBe(true);
    expect(isSameOrigin({ origin: "http://localhost:3013", host: "localhost:3013" })).toBe(true);
  });

  it("uses the first entry of a comma-separated forwarded host", () => {
    expect(isSameOrigin({ origin: "https://app.example", host: "internal:3000", forwardedHost: "app.example, proxy.internal" })).toBe(true);
    expect(isSameOrigin({ origin: "https://proxy.internal", host: "internal:3000", forwardedHost: "app.example, proxy.internal" })).toBe(false);
  });

  it("prefers the forwarded host over the Host header", () => {
    expect(isSameOrigin({ origin: "https://internal:3000", host: "internal:3000", forwardedHost: "app.example" })).toBe(false);
  });

  it("compares hosts case-insensitively", () => {
    expect(isSameOrigin({ origin: "https://app.example", host: "App.Example" })).toBe(true);
    expect(isSameOrigin({ origin: "https://APP.example", host: "internal:3000", forwardedHost: "APP.EXAMPLE" })).toBe(true);
  });

  it("rejects a 'null' origin", () => {
    expect(isSameOrigin({ origin: "null", host: "app.example" })).toBe(false);
  });

  it("rejects a missing or malformed origin and a missing host", () => {
    expect(isSameOrigin({ origin: null, host: "app.example" })).toBe(false);
    expect(isSameOrigin({ origin: "not a url", host: "app.example" })).toBe(false);
    expect(isSameOrigin({ origin: "https://app.example", host: null })).toBe(false);
    expect(isSameOrigin({ origin: "https://app.example", host: " , other" })).toBe(false);
  });

  it("rejects a mismatching host or port", () => {
    expect(isSameOrigin({ origin: "https://evil.example", host: "app.example" })).toBe(false);
    expect(isSameOrigin({ origin: "http://localhost:3000", host: "localhost:3013" })).toBe(false);
  });
});
