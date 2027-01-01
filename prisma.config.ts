import "dotenv/config";
import { defineConfig } from "prisma/config";

// Prisma 7 CLI configuration (migrate, db seed, generate). The CLI no longer loads `.env` by itself, hence dotenv;
// variables that are already set (dotenv-cli in the `:prod` / `:staging` scripts, CI, hPanel) win over `.env`.
// Migrations need a session connection: DIRECT_URL (on Supabase the session pooler, port 5432). The app's own
// queries use DATABASE_URL through the driver adapter in `src/server/db-connection.ts`.
// `prisma generate` runs in builds that may have neither variable, so a missing URL must not throw here.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: process.env.DIRECT_URL || process.env.DATABASE_URL || "" },
});
