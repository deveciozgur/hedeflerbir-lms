import { describe, expect, it } from "vitest";
import { poolConfig } from "./db-connection";

describe("poolConfig", () => {
  it("turns Prisma 6 URL parameters into pool options and strips them from the URL", () => {
    const config = poolConfig("postgres://u:p@localhost:51214/template1?sslmode=disable&connection_limit=1&connect_timeout=0&pool_timeout=0&socket_timeout=0&pgbouncer=true");
    expect(config.connectionString).toBe("postgres://u:p@localhost:51214/template1");
    expect(config.max).toBe(1);
    expect(config.connectionTimeoutMillis).toBe(0);
    expect(config.ssl).toBe(false);
  });

  it("uses TLS without certificate verification for a remote pooler, as Prisma 6 did", () => {
    const config = poolConfig("postgresql://postgres.ref:p@aws-0-eu.pooler.supabase.com:6543/postgres?pgbouncer=true");
    expect(config.connectionString).toBe("postgresql://postgres.ref:p@aws-0-eu.pooler.supabase.com:6543/postgres");
    expect(config.ssl).toEqual({ rejectUnauthorized: false });
    expect(config.max).toBeUndefined();
    expect(config.connectionTimeoutMillis).toBe(10_000);
  });

  it("verifies the certificate only when asked", () => {
    expect(poolConfig("postgresql://u:p@db.example.com/app?sslaccept=strict").ssl).toEqual({ rejectUnauthorized: true });
    expect(poolConfig("postgresql://u:p@db.example.com/app?sslmode=verify-full").ssl).toEqual({ rejectUnauthorized: true });
    expect(poolConfig("postgresql://u:p@db.example.com/app?sslmode=require").ssl).toEqual({ rejectUnauthorized: false });
  });

  it("keeps a local database off TLS unless the URL asks for it", () => {
    expect(poolConfig("postgresql://u:p@127.0.0.1:5432/app").ssl).toBe(false);
    expect(poolConfig("postgresql://u:p@localhost:5432/app?sslmode=require").ssl).toEqual({ rejectUnauthorized: false });
    expect(poolConfig("postgresql://u:p@db.example.com/app?sslmode=disable").ssl).toBe(false);
  });

  it("passes a non-default schema on and takes the longer of the two timeouts", () => {
    const config = poolConfig("postgresql://u:p@localhost:5432/app?schema=lms&pool_timeout=10&connect_timeout=5");
    expect(config.schema).toBe("lms");
    expect(config.connectionTimeoutMillis).toBe(10_000);
    expect(poolConfig("postgresql://u:p@localhost:5432/app?schema=public").schema).toBeUndefined();
  });
});
