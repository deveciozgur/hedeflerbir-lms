# HedeflerBir LMS · app.hedeflerbir.com

Next.js 16 (App Router, RSC, Server Actions) · strict TypeScript · Prisma + PostgreSQL · Auth.js v5 · Tailwind CSS v4 · Radix UI · Motion

The app's interface is in Turkish.

## Installation

```bash
cp .env.example .env          # for AUTH_SECRET: npx auth secret
docker compose up -d          # or a Postgres URL such as Neon / Supabase
npm install
npm run db:deploy             # applies the migrations under prisma/migrations
npm run db:seed               # demo accounts and sample data (idempotent, safe to run again)
npm run dev                   # http://localhost:3013 (3000 and 3003 are used by other local projects)
```

**Without Docker:** `npx prisma dev --name hedeflerbir --detach` starts a local PostgreSQL database (PGlite).
Use the TCP address from its output as `DATABASE_URL` and `DIRECT_URL`, and append `&connection_limit=1&pgbouncer=true` to `DATABASE_URL`
(PGlite accepts a single connection and doesn't support prepared statements).

If neither `SMTP_HOST` nor `RESEND_API_KEY` is set, no e-mails are sent; their plain-text version (links included) is written to the server console.

The demo accounts below use the password from `SEED_PASSWORD`, or `HedeflerBir2026!` if it isn't set. Every seed run resets these accounts' passwords. In development, the "Demo ... Doldur" ("Fill in demo ...") buttons on the login pages fill in the form; in production they appear only with `DEMO_LOGIN_ENABLED=true`. Names are the seeded Turkish display names.

| Role | Name | E-mail | Login portal |
| --- | --- | --- | --- |
| Admin | Sistem Yöneticisi | admin@hedeflerbir.com | `/login` |
| Instructor | Ahmet Yılmaz | egitmen@hedeflerbir.com | `/expert-login` |
| Mentor | Burak Demir | mentor@hedeflerbir.com | `/expert-login` |
| Student | Can Öztürk | ogrenci@hedeflerbir.com | `/login` |

## Integration tests

`npm test` covers the pure domain rules. `npm run test:integration` runs the real server actions, the auth guard, the login `authorize()` and the file/calendar routes against a separate database that is **wiped on every run**:

```bash
npx prisma dev --name hedeflerbir-test --detach   # a second local PostgreSQL, apart from the dev one
# put its TCP address in .env as TEST_DATABASE_URL="postgresql://...:<port>/template1?sslmode=disable"
npm run test:integration
```

The suite refuses a database that isn't on this machine or that equals `DATABASE_URL`. CI runs it on every push against its own throwaway Postgres.

## Architecture

```
src/
├─ app/                     # Routing only: thin pages
│  ├─ (auth)/               # /login, /expert-login
│  ├─ (student)/            # /dashboard, /courses, /assignments, /mentors …
│  ├─ instructor/           # Instructor mode
│  ├─ mentor/               # Mentor mode
│  └─ admin/                # Control center
├─ modules/<context>/       # Bounded contexts (DDD)
│  ├─ domain/               # Pure TS: rules, value objects, policies (framework-free)
│  ├─ application/          # Queries (server-only) and Server Actions
│  └─ ui/                   # Context-specific components
├─ components/ui/           # Atomic design system (shadcn architecture)
├─ components/layout/       # AppShell, sidebar, error/loading boundaries
├─ server/                  # Infrastructure: Prisma client, Auth.js
└─ proxy.ts                 # Route RBAC + CSP nonce (Next.js 16 proxy) → modules/identity/domain/access-policy.ts
```

### Authorization (RBAC)

- `access-policy.ts` maps every route area to its role(s) and login portal; it is a pure function, and the proxy (`src/proxy.ts`) and server guards use the same rule.
- **Smart routing:** after login, `/` → the role's home page (`/dashboard`, `/instructor`, `/mentor`, `/admin`).
- **Portal split:** instructors and mentors log in only through `/expert-login`, participants and admins only through `/login`.
- **Defense in depth:** every area layout re-verifies on the server with `getViewer(role)`; mutations also use `requireRole`.

## Deployment

**Required:** `DATABASE_URL` (PostgreSQL, app queries), `DIRECT_URL` (migration connection; locally the same as `DATABASE_URL`), `AUTH_SECRET`, `AUTH_URL`, `AUTH_TRUST_HOST=true`.
**Optional (empty or `disabled` ⇒ safe fallback):** e-mail through your own mail server (`SMTP_HOST`, `SMTP_PORT` (default 465), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE=false` only for STARTTLS on 587) or Resend (`RESEND_API_KEY`), both with `EMAIL_FROM`; SMTP wins when both are set. For a Hostinger mailbox: `smtp.hostinger.com`, port 465, the mailbox address and its password, and `EMAIL_FROM` set to that address. S3/R2 (`S3_*`).
The build succeeds without any environment variables; external services kick in only at runtime, when given real values.

After a deploy, `GET /api/health` returns `{"status":"ok","database":"ok","buildId":"..."}` (503 when the database doesn't answer); a new `buildId` confirms the deploy went live. Use the same URL for an uptime monitor. Every push to `main` runs CI (GitHub Actions: migrations, seed, preflight, dependency audit); a red run means the commit shouldn't be deployed.

| Service missing | Behavior |
| --- | --- |
| E-mail (SMTP or Resend) | E-mails are skipped; the log shows only the recipient and subject (reset links are not logged). The "Şifremi unuttum" (forgot password) form says e-mail is unavailable and to ask an admin, who can set a temporary password with "Şifre sıfırla" (reset password) on `/admin/users`. |
| E-mail provider errors | CSV-import invitations go out a few at a time and are retried twice; any that still fail are logged as "Davet e-postası gönderilemedi" (invitation e-mail failed) in the audit log, and the admin who ran the import gets one notification with the count. Give those people a temporary password with "Şifre sıfırla" (reset password). |
| S3/R2 | Uploads are written to the local disk (`UPLOADS_DIR`, default `.uploads`); a warning is logged on first use. |
| Invalid `AUTH_URL` | `https://app.hedeflerbir.com` is used and a warning is logged. |

### Hostinger (Node.js Web App)

1. **Database:** Hostinger's managed databases are MySQL; this project uses **PostgreSQL**. Use a hosted PostgreSQL provider such as Neon or Supabase. For Supabase (Project Settings → Database → Connection string):
   - `DATABASE_URL`: transaction pooler, port **6543**, ending in `?pgbouncer=true` (the app uses this).
   - `DIRECT_URL`: session pooler, port **5432** (used only by `prisma migrate`).
   - If the password contains characters such as `@ : / ? # %`, URL-encode them (e.g. `@` → `%40`).
2. **Environment variables:** set them in hPanel. The build and start commands can stay at their defaults: `npm run build` (also generates the Prisma client) and `npm start`.
3. **Production credentials on your computer:** put the production `DATABASE_URL`, `DIRECT_URL` and (for step 5 only) `SEED_PASSWORD` in `.env.hostinger.local` in the project folder. The file is git-ignored; the `:prod` scripts load it with `dotenv-cli`, so the connection strings never appear in a command line or your shell history.
4. **Migrations (on the first deploy and after every schema change),** from your own computer; the Hostinger build doesn't run them:
   ```bash
   npm run db:status:prod   # which migrations are pending
   npm run db:deploy:prod   # apply them
   ```
5. **First admin account (only on an empty database, once):** `npm run db:seed:prod`. The seed refuses any database that isn't on this machine unless `SEED_ALLOW_PRODUCTION=true` (the script sets it), and then needs a custom `SEED_PASSWORD` of at least 12 characters. It resets the demo accounts' passwords on every run, so don't run it again on a live database. Afterwards, delete or suspend the demo accounts and change the admin password.
6. **Domain:** while testing on a temporary domain, set `AUTH_URL` to that address; when you switch to `app.hedeflerbir.com`, set it back to that address.
7. **Uploads:** until S3/R2 is configured, files stay on the server disk and may be deleted on redeploy. For persistence, enter the R2 details or point `UPLOADS_DIR` at a persistent directory outside the app folder.
8. **Scheduled jobs:** set `CRON_SECRET` in hPanel's environment variables (at least 32 random characters, e.g. from `openssl rand -hex 32`) and apply the change, then add an hourly cron job in hPanel (Advanced → Cron Jobs) of type **Node.js** with the command `scripts/cron.js` and "Saatte bir" (hourly, `0 * * * *`). Hostinger publishes the standalone build, which contains the script because `next.config.ts` lists it in `outputFileTracingIncludes`; hPanel runs it as `node --env-file=<the deployed .env> scripts/cron.js`, so the script reads `CRON_SECRET` and `AUTH_URL` from the app's own variables and the secret never appears in the cron command. "Çıktıyı Görüntüle" (view output) shows one `[cron] <status> <body>` line per run. Hosts without such a job type can call the endpoint directly:
   ```bash
   curl -fsS -X POST -H "Authorization: Bearer <CRON_SECRET>" https://app.hedeflerbir.com/api/cron
   ```
   It sends due-assignment reminders to every participant, keeps mentors' weekly slots generated, re-syncs badges and deletes expired reset links. The answer lists each job with `ok` and a count; a failed job returns HTTP 500 and is logged as `[cron] <job> failed`. Without the cron job, reminders still reach participants when they open their dashboard.

For a Docker/self-contained setup, build with `NEXT_OUTPUT=standalone` and run `node .next/standalone/server.js`.

### Staging and the public demo

Production holds real participants, so it should not double as the demo. A staging copy takes over both roles: trying a deploy before it reaches participants, and showing the platform to visitors.

1. **Database:** create a second Supabase project (the free tier is enough) and run the migrations on it. Never point staging at the production database.
2. **App:** add a second Node.js app in hPanel on `staging.hedeflerbir.com`, linked to the same repository with the branch `staging`. hPanel builds a branch on every push to it, so production (`main`) and staging (`staging`) deploy independently.
3. **Environment variables:** the same list as production, with their own values:
   - `AUTH_URL` is the staging address;
   - `AUTH_SECRET` and `CRON_SECRET` are new random values, never production's;
   - the database URLs point at the staging project;
   - leave `DEMO_LOGIN_ENABLED` unset: `true` shows the "Demo ... Doldur" (fill in demo) buttons, but it also sends the demo password, the admin's included, to everyone who opens the login page. After a public demo, unset it, put a new `SEED_PASSWORD` in `.env.staging.local` and run `npm run db:seed:staging` (resets the demo passwords and ends open sessions);
   - leave `SMTP_*` unset so staging never e-mails real people;
   - `UPLOADS_DIR` is its own absolute folder outside the app folder (not production's), or a separate R2 bucket;
   - leave `RESEND_API_KEY` unset too.
4. **Credentials on your computer:** put the staging `DATABASE_URL`, `DIRECT_URL` and `SEED_PASSWORD` in `.env.staging.local` (git-ignored, protected like the production file), then:
   ```bash
   npm run db:status:staging
   npm run db:deploy:staging
   npm run db:check:staging  # read-only: the app's driver reaches the staging database
   npm run db:seed:staging   # demo data and accounts; safe to repeat on staging
   ```
5. **Order of a release:** push the change to `staging` → CI green and the staging build live (`/api/health` shows a new `buildId`) → click through the changed pages with the demo accounts → fast-forward `main` to the same commit (`git push origin staging:main`), which deploys production. Migrations go to staging first (`db:deploy:staging`), then `db:deploy:prod`. Staging only ever holds seeded demo data: never copy production data into it. A free Supabase project pauses after a week without use; restart it in the Supabase dashboard.
6. **Production:** once staging serves the demo, suspend the demo accounts on production in `/admin/users` and stop running `db:seed:prod` there.
