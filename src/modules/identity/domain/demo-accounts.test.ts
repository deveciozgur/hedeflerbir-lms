import { describe, expect, it } from "vitest";
import { DEFAULT_DEMO_PASSWORD, isLocalDatabaseUrl, seedRefusal } from "./demo-accounts";

const LOCAL = "postgres://postgres:postgres@localhost:51214/template1?sslmode=disable";
const REMOTE = "postgresql://user:secret@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?pgbouncer=true";

describe("isLocalDatabaseUrl", () => {
  it("accepts this machine only", () => {
    expect(isLocalDatabaseUrl(LOCAL)).toBe(true);
    expect(isLocalDatabaseUrl("postgresql://a:b@127.0.0.1:5432/db")).toBe(true);
    expect(isLocalDatabaseUrl("postgresql://a:b@[::1]:5432/db")).toBe(true);
    expect(isLocalDatabaseUrl(REMOTE)).toBe(false);
  });

  it("treats a missing or malformed URL as not local", () => {
    expect(isLocalDatabaseUrl(undefined)).toBe(false);
    expect(isLocalDatabaseUrl("not a url")).toBe(false);
  });
});

describe("seedRefusal", () => {
  it("allows the local database with the default password", () => {
    expect(seedRefusal({ DATABASE_URL: LOCAL })).toBeNull();
  });

  it("refuses a remote database without SEED_ALLOW_PRODUCTION, whatever NODE_ENV says", () => {
    expect(seedRefusal({ DATABASE_URL: REMOTE, SEED_PASSWORD: "a-strong-custom-pass" })).toMatch(/SEED_ALLOW_PRODUCTION/);
  });

  it("refuses NODE_ENV=production without SEED_ALLOW_PRODUCTION, even locally", () => {
    expect(seedRefusal({ DATABASE_URL: LOCAL, NODE_ENV: "production" })).toMatch(/SEED_ALLOW_PRODUCTION/);
  });

  it("refuses a remote database with a missing, default or short password", () => {
    const base = { DATABASE_URL: REMOTE, SEED_ALLOW_PRODUCTION: "true" };
    expect(seedRefusal(base)).toMatch(/SEED_PASSWORD/);
    expect(seedRefusal({ ...base, SEED_PASSWORD: DEFAULT_DEMO_PASSWORD })).toMatch(/SEED_PASSWORD/);
    expect(seedRefusal({ ...base, SEED_PASSWORD: "short" })).toMatch(/SEED_PASSWORD/);
  });

  it("allows a remote database with approval and a strong custom password", () => {
    expect(seedRefusal({ DATABASE_URL: REMOTE, SEED_ALLOW_PRODUCTION: "true", SEED_PASSWORD: "a-strong-custom-pass" })).toBeNull();
  });
});
