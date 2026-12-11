import { execSync } from "node:child_process";
import { loadEnvFile } from "node:process";
import { existsSync } from "node:fs";
import { testDatabaseUrl } from "./test-database";

/** Applies the migrations to the test database once per run (the same command production uses). */
export default function setup() {
  if (existsSync(".env")) loadEnvFile(".env");
  const url = testDatabaseUrl();
  execSync("npx prisma migrate deploy", { stdio: "pipe", env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url } });
}
