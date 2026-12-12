# HedeflerBir LMS: Project Health Audit

- **Date:** 11 December 2026
- **Commit:** `a029d23`
- **Scope:** the whole repository (`src/`, `prisma/`, configuration, dependencies, docs).
- **Method:** read-only and evidence-based.
  - Ran: `prisma validate`, `tsc --noEmit`, `eslint .`, `vitest run`, `npm audit` and `npm outdated`.
  - Reviewed: security, database, performance, API, code quality, tests, DevOps and docs, then re-verified the key findings in the code by hand.
- **What was not touched:** no application code was changed. No production system was queried, and the production secrets file was not read.

**Status update (11 December 2026, after the audit).** These were fixed in code and verified locally:
- SEC-1/DB-1: migration `20261211120000_enable_rls_all_tables`, applied to production on 11 December 2026 (a read-only check found no table without RLS);
- SEC-5: `seedRefusal()`;
- SEC-6;
- DB-2;
- DB-3;
- SEC-2 (the attempt is reserved before bcrypt);
- SEC-4 (10 per e-mail and IP, 50 per e-mail);
- SEC-3: the IP comes from `X-Real-IP`, which live probes showed Hostinger's proxy sets and overwrites;
- OPS-1: GitHub Actions CI (branch protection on `main` is still a GitHub setting to turn on);
- OPS-2 partly: structured error logging with the digest (no external tracker yet);
- OPS-3: `GET /api/health` (an external uptime monitor still has to be pointed at it);
- PERF-1: roll call up to 10,000 participants, changed rows only, bulk writes (tested with 1,200);
- PERF-3 and CQ-4: the badge sync is batched (500 per transaction) under one advisory lock;
- API-1 / P1-8: pooled, rate-limited SMTP; invitations sent three at a time with two retries; failures audited (`user.invite_email_failed`) and reported to the admin in one notification;
- DOC-1 / DOC-2 / P1-9: README uses the `db:*:prod` scripts instead of inline production URLs; `.env.example` drops the unused `S3_PUBLIC_URL` and documents `NEXT_BUILD_CPUS`;
- SEC-7 partly: the skipped-e-mail log line masks the recipient;
- TEST-1 / P1-7: integration suite (`npm run test:integration`, 30 tests, run in CI) for the guard, `authorize()`, roll call and badge sync, the mentor session lifecycle, and the submission file and appointment `.ics` routes. Not yet covered: queries and pages, password reset and the CSV import action;
- P2-8 (SEC-7, SEC-8, SEC-9): provider errors mask addresses; the password-change re-sign-in records no consent; exports and admin thread reads are audited. The legal review of the consent basis is still open;
- P2-7 (DB-4 to DB-9): unique `lower(email)`; `Restrict` on the user side of history and on certificates; teams with session history can't be deleted; team members checked under the `admins` lock; approval and meeting-link notifications in the status transaction; same-start slot reuse keeps the length of cancelled history. Not changed: lesson and module deletes still remove progress on the hidden self-paced course (a product decision);
- P2-5 (CQ-1 to CQ-3): one attendance rule and status type; shared `percentage`/`average`/`gradedShares`; active-participant scope for submission rates and scores; DRAFT excluded from badge stats;
- P2-9 (API-2, API-3, API-5): in-memory rate limits on messaging, uploads, exports and public certificates; one JSON error body for route handlers; S3 and Resend timeouts. Limits are per process: with more than one instance they would need a shared store;
- P2-3 (OPS-7, part of OPS-6 and DB-12): `POST /api/cron` with a secret runs due reminders, slot top-up, badge re-sync and reset-token cleanup hourly; it needs `CRON_SECRET` and an hPanel cron job. Still open: e-mailed reminders, retention for notifications, audit log and learning activity (a KVKK retention decision), retries for other `after()` work;
- P2-10 (SEC-10, SEC-11): nonce-based CSP with 'strict-dynamic' on every page (styles still 'unsafe-inline'); `mustChangePassword` enforced server-side for every server action.
- P2-2 (PERF-4): new passwords are hashed with Node's built-in scrypt (N=2^14, r=8, p=5) on the libuv threadpool, so hashing no longer blocks the only thread; no native module to build on Hostinger. bcrypt hashes still verify and are replaced on the next successful login;
- P2-4 (OPS-9): README "Staging and the public demo" describes a second Supabase project and hPanel app with `db:*:staging` scripts (`.env.staging.local`, protected like the production file). Creating them, and suspending the demo accounts on production, are the user's steps;
- P2-11 (DEP-2): the patched packages are pinned exactly (`minimatch` 11.0.10, `exceljs` 4.4.0, which fixes both `archiver-utils` copies through the lockfile; `next-auth` was already exact). The upgrade plan is in section 15.
- P2-1 (PERF-2): `/admin/trainings` sends counts per training and loads the roll call when its dialog opens (`getRollCallAction`); `/participants`, `/instructor/students` and `/admin/participants` search (`?q=`) and page (`?page=`, 48 per page, `src/lib/list-query.ts`, `components/ui/list-controls.tsx`) in the database; the admin home loads the new-team dialog's options on open; `getAdminAnalytics` aggregates with `groupBy`/`count` and one raw query instead of loading every submission and roll call. `/admin/teams` still loads every participant for its member picker;
- P2-6 (ARCH-1..3): `appointmentTransition()` (`mentoring/domain/appointment-transition.ts`, with a test over every status, event and actor) decides every session status change; `mentoring.actions.ts` is split into `session-scheduling`, `session-lifecycle`, `meeting-link` and `availability` actions; the calendar and submission-file routes use module queries; `domain/` imports are fenced by ESLint (`import/no-restricted-paths` plus `no-restricted-imports`). Cycles left by design: assessment, assignments and engagement with learning, and learning/mentoring with people (`PersonCardGrid`). File references above to `mentoring.actions.ts` predate the split.

The findings below describe the code as audited at `a029d23`.

**How to read the findings.**
- **CONFIRMED** means the code proves the issue.
- **POTENTIAL** means it depends on production state or hosting behaviour that could not be observed from the repository.
- **Could not verify** marks claims that need someone with production access.

---

## 1. Executive summary

HedeflerBir is a carefully built, single-tenant Next.js 15 application for a bootcamp-sized cohort (tens to a few hundred participants).

**Strong points:**
- The application-layer security is above average for a project of this size:
  - every server action starts with `requireRole` and re-checks ownership in the query;
  - sessions are revoked through `sessionVersion`;
  - reset tokens are hashed and single-use;
  - uploads are whitelisted and sandboxed;
  - CSV exports neutralise formulas;
  - there is no `dangerouslySetInnerHTML` and no SSRF surface.
- The pure domain layer is clean and tested.
- Concurrency is handled with advisory locks and conditional updates.
- Type checking and lint are clean, and all 76 tests pass.

**Where the risk sits.** Mostly not in the code paths people use every day, but in four places:

1. **The database perimeter.**
   - The migrations never enable Row Level Security on 20 of the 34 tables, including `User` (password hashes), `Message` and `PasswordResetToken`.
   - CLAUDE.md claims every table has RLS.
   - If production matches the migrations, the Supabase REST API is the weakest point of the system.
   - Production state could not be verified.
2. **Operations.**
   - There is no CI, no error tracking, no health check and no documented backup or restore.
   - Uploads are lost on every deploy unless R2 or an absolute `UPLOADS_DIR` is configured.
3. **Scale cliffs.**
   - A hard limit of 1,000 records makes roll call impossible above 1,000 enrolled participants.
   - Several admin and participant pages load entire tables into memory on every request.
4. **Test coverage of the real flows.**
   - Nothing outside `domain/` is tested: no `authorize()`, no server action, no route handler and no badge sync.

**Verdict.** Production-ready for the current cohort size, provided three things are checked or fixed right away: RLS in Supabase, persistent upload storage, and backups. It is not ready to grow to thousands of participants without the performance work in section 13.

---

## 2. Architecture overview

| Layer | What it is |
| --- | --- |
| Runtime | One Next.js 15 (App Router, RSC, Server Actions) Node process on Hostinger shared hosting, deployed by hand from `main` in hPanel |
| Auth | Auth.js v5 beta (`5.0.0-beta.32`), credentials provider, JWT sessions (7-day `maxAge`), revoked through `User.sessionVersion` re-read on every request (`src/server/auth/guards.ts`) |
| Data | Prisma 6 → Supabase Postgres through PgBouncer; 34 tables, 13 migrations, applied by hand from a laptop (`npm run db:deploy:prod`) |
| Storage | `src/server/storage`: S3/R2 when `S3_*` is set, otherwise local disk (`UPLOADS_DIR`) |
| E-mail | Own SMTP (nodemailer), Resend as fallback, skipped when neither is configured |
| Code layout | DDD-style modules `src/modules/<context>/{domain,application,ui}` across 13 contexts (identity, learning, people, assessment, assignments, mentoring, messaging, notifications, engagement, administration, search, ...); thin pages in `src/app/**` |
| Background work | No scheduler. Side effects run in `after()` after the response (badge sync, e-mails, due reminders) |
| Tests | Vitest, `domain/` only (16 files, 76 tests); no integration or e2e tests |
| Size | 352 TS/TSX files, about 25.8k lines |

**How the parts talk to each other:**
- The browser talks to RSC pages and server actions.
  - Pages call `*.queries.ts` (server-only read models).
  - Server actions call `*.actions.ts`, which guard, validate with Zod and write.
- Both go through `src/server/db.ts` to Postgres.
- Route handlers under `src/app/api/**` serve:
  - files (submissions, avatars),
  - calendar `.ics`,
  - certificates (public by code),
  - admin exports (CSV/XLSX/PDF),
  - the password change.
- The middleware does the first RBAC pass (`resolveAccess`). Each page and action re-checks with `requireRole`.

---

## 3. Overall health score

| Category | Score | Reasoning |
| --- | --- | --- |
| Architecture | 7 | Clear module and layer split; domain code is framework-free. Modules depend on each other in both directions (ARCH-1). Single process with in-memory state. Fits the current scale. |
| Code quality | 8 | No `any` and no `@ts-ignore`; no empty `catch`; no dead files; consistent `ActionResult`. A few duplicated rules (attendance rate, percentages) and one oversized file (`mentoring.actions.ts`). |
| Security | 6 | Strong application layer. The RLS gap on 20 tables (High, unverified in production), the throttle race and the spoofable IP key, and suspension that doesn't revoke on reactivation pull it down. |
| Performance | 5 | Fine at today's size. Unbounded whole-table reads, a roll-call cap of 1,000, a sequential badge sync and pure-JS bcrypt on the only thread are scale cliffs. |
| Database | 7 | History protected with `Restrict`, advisory locks, a partial unique index, FK indexes. Missing RLS, a case-sensitive e-mail unique, two unguarded races (DB-2, DB-3), no backups documented. |
| API design | 6 | Auth-first and id-validated route handlers; good export design. Inconsistent error bodies, no rate limiting beyond login and reset, invite e-mail fan-out without pooling or retry. |
| Testing | 3 | Good pure-domain tests, but no test exercises authentication, a server action, a route handler, the badge sync or the mentoring state machine. No coverage, integration or e2e tooling. |
| DevOps | 3 | No CI, no error tracking, no health check, no staging, manual migrations out of step with deploys, uploads not persistent by default, no backup or rollback plan. The build configuration itself is solid. |
| Maintainability | 7 | CLAUDE.md is an unusually precise map of the system, and conventions are followed. Bus factor and the lack of tests make changes riskier than they look. |
| Documentation | 7 | CLAUDE.md is thorough and mostly accurate. README misses the dev and release workflow, shows production URLs inline, and has no API reference or backup notes. One wrong claim (RLS). |
| **Overall** | **59 / 100** | A well-written application with a thin operational safety net. |

---

## 4. Category-by-category assessment

**Architecture (7).**
- Layering is respected: no file under `domain/` imports Prisma, Next or `server-only`.
- The weak spots:
  - cross-module cycles (learning ↔ assessment, learning ↔ engagement, people ↔ administration);
  - four route handlers that query `db` directly and so duplicate access rules outside their module (ARCH-2);
  - the mentoring state machine is implemented imperatively across three long actions (ARCH-3).
- The single-process model (in-memory throttle, `after()` side effects, local uploads) is a deliberate fit for Hostinger. It is also what stops the app from scaling out.

**Code quality (8).** The only notable debt:
- two `attendanceRate` functions with different signatures, plus inline copies of the same rule (CQ-1);
- duplicated `average` and percentage helpers (CQ-2);
- `isRestrictViolation` relies on a regex over Prisma error text and has no test (CQ-5).

**Security (6).** See section 6.

**Performance (5).** See section 7.

**Database (7).** See section 9.

**API design (6).**
- Status codes are sensible.
- Bodies are a mix of plain text and JSON (API-3).
- There is no rate limiting on messaging, uploads, exports or public certificate PDFs (API-2).
- A CSV import can trigger up to 500 SMTP connections at once, with failures only logged (API-1).
- S3 and Resend clients have no explicit timeouts (API-5).

**Testing (3).** See section 10.

**DevOps (3).** See section 11.

**Documentation (7).**
- CLAUDE.md matched the code in almost every check. The exceptions are the RLS claim and that `topUpTemplateSlots` is now admin-only.
- README step 3 shows production database URLs inline in shell commands, which leaves secrets in shell history. It should use `db:status:prod` / `db:deploy:prod` instead (DOC-2).
- `.env.example` lists `S3_PUBLIC_URL`, which is never read, and omits `NEXT_BUILD_CPUS` (DOC-1).

---

## 5. Critical findings

No finding is a proven, exploitable critical vulnerability in the code. Three items are critical **if** production is in the state the repository suggests. Each needs a check by someone with production access.

| ID | Finding | Why critical | Status |
| --- | --- | --- | --- |
| SEC-1 / DB-1 | RLS is never enabled on 20 tables (`User`, `PasswordResetToken`, `Message`, `Profile`, `Submission`, `Appointment`, `Notification`, `SupportTicket`, ...) | Supabase exposes `public` over PostgREST. With the anon key, anyone could read or write password hashes and private messages, bypassing the app. | CONFIRMED in migrations; production could not be verified |
| OPS-5 / DB-10 | Uploads live in the per-deploy folder unless `S3_*` or an absolute `UPLOADS_DIR` is set | Every deploy deletes submitted assignment files and avatars, while the database rows remain | CONFIRMED by design; production config could not be verified (the admin home shows a warning when it applies) |
| OPS-8 / DB-11 | No documented backup, point-in-time recovery or restore procedure | A bad migration or a manual mistake on Supabase has no documented way back | CONFIRMED absence in docs |

**Check RLS now (read-only, in the Supabase SQL editor):**

```sql
select c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
```

Any rows returned are tables without RLS. The fix is one migration with `ALTER TABLE "<name>" ENABLE ROW LEVEL SECURITY;` for each table. The app connects as the table owner, so it is unaffected.

**Mitigating factor.** The app never sends the Supabase anon key to browsers, because it doesn't use the Supabase client. Exploiting SEC-1 therefore requires that key to leak first. RLS is still the defence in depth that should be there.

---

## 6. Security findings

**Controls verified as working (summary):**
- **Server actions:** all 63 exported actions start with `requireRole`, except the intentionally public login and reset actions and sign-out. Inputs are Zod-validated, and ownership is enforced in the Prisma `where`.
- **Route handlers:** every handler authenticates and validates ids with `recordId()`.
- **Revocation:** `sessionVersion` is re-read on every request; password reset, password change and admin reset bump it.
- **Passwords:** bcrypt cost 12, with a dummy compare against timing attacks.
- **Reset tokens:** 256-bit, stored as sha256, 30 minutes, single-use.
- **Redirects:** `safeCallbackPath` compares resolved origins.
- **Links:** every rendered link is validated as http(s).
- **Markdown:** react-markdown with no raw HTML.
- **Uploads:** submissions use an extension whitelist and a 20 MB cap; avatars are checked by magic bytes; previews run under a sandbox CSP; the avatar path is regex-checked with a traversal guard.
- **Exports:** CSV formula neutralising; XLSX writes strings as text cells.
- **Headers:** CSP, HSTS, `frame-ancestors 'none'`, nosniff.
- **Secrets:** none in tracked files.

| ID | Sev. | Status | Finding and evidence | Fix |
| --- | --- | --- | --- | --- |
| SEC-1 | High | CONFIRMED (repo) / unverified (production) | No RLS on 20 tables: `prisma/migrations/20261031000000_init/migration.sql`. RLS exists only in `20261101000000_lms_core:318-329`, `20261102000000_program_revision:58`, `20261207120000_...:24`. CLAUDE.md says all tables have it. | Run the query in section 5. Add an RLS migration via `/db-sync`. Consider `REVOKE ALL ... FROM anon, authenticated`. Correct CLAUDE.md. |
| SEC-2 | Medium | CONFIRMED | Login throttle race: `src/server/auth/index.ts:78` checks `isLocked` before the awaited bcrypt; the failure is recorded only afterwards (`:85`, `:104`). Parallel POSTs all pass the check. The 10-per-email limit holds only for sequential attempts. | Reserve the attempt synchronously before the first `await`; reset on success. Add a concurrency unit test. |
| SEC-3 | Medium | POTENTIAL | IP key from the left-most `X-Forwarded-For` entry (`src/server/auth/login-throttle.ts:11`), which the client controls if Hostinger's proxy appends to it. That bypasses the per-IP login and reset limits. Spoofed keys can also flood the 10,000-key store and evict real e-mail lockouts. | Confirm how Hostinger builds the header; use the trusted right-most hop or `x-real-ip`. Separate stores or evict IP keys first. |
| SEC-4 | Low-Med | CONFIRMED | Targeted lockout: anyone who knows a user's e-mail can lock that account for 15 minutes, repeatedly (`index.ts:78-81`). | Throttle per (email, IP) pair, or use progressive delay instead of a hard lock. |
| SEC-5 | Medium | POTENTIAL | The seed can put a publicly known ADMIN password into production: `demo-accounts.ts:8` default `HedeflerBir2026!`; the `prisma/seed.ts` guard depends on `NODE_ENV`, which is unset when `db:seed:prod` runs locally; the upsert forces `isActive: true` and doesn't bump `sessionVersion`. | Fail closed for non-local databases without `SEED_PASSWORD`. Set `mustChangePassword` on non-local seeds. Don't reactivate accounts. Consider no demo ADMIN in production. |
| SEC-6 | Low | CONFIRMED | Reactivating an account or reverting a role restores old sessions: `user-admin.actions.ts:62-71` `updateAccount` changes `isActive`/`role` without bumping `sessionVersion`. A JWT stolen before suspension works again after reactivation (7-day lifetime). | `sessionVersion: { increment: 1 }` in `updateAccount`. |
| SEC-7 | Low | CONFIRMED | Unmasked recipient e-mail in production logs: `src/server/email/index.ts:67` `[email:skipped] → ${to}`; raw SMTP errors that can contain addresses are logged too. | Use `maskEmail(to)`; log the error name only. |
| SEC-8 | Low (KVKK) | CONFIRMED | A password change records fresh KVKK consent the user never saw: `api/account/password/route.ts:65` passes `kvkkConsent: "true"`, so `authorize()` writes the current notice version. | A re-auth flag that skips the consent write. |
| SEC-9 | Low (KVKK) | CONFIRMED | No audit event when an admin reads private message threads (`messaging/ui/messages-screen.tsx:28-35`) or downloads personal-data exports (`api/admin/exports/route.ts`). | Add `message.thread_viewed_by_admin` and `export.downloaded` audit events. |
| SEC-10 | Low | CONFIRMED | CSP `script-src 'self' 'unsafe-inline'` (`next.config.ts:14`). No XSS sink was found today. | Nonce-based CSP later. |
| SEC-11 | Low | CONFIRMED | `mustChangePassword` is enforced only in the UI. Actions work with the admin-issued temporary password. | Decide; if needed, block mutations in `requireRole` while the flag is set. |
| SEC-12 | Info | CONFIRMED | Video completion trusts client-sent positions (`learning.actions.ts:21-89`). Affects only the DRAFT self-paced course today. | Accept, or bound it by server-side elapsed time. |
| SEC-13 | Info | CONFIRMED | E-mail in a URL query string (`search.actions.ts:110`). | Link by user id. |
| SEC-14 | Info | POTENTIAL | `trustHost: true` relies on `AUTH_URL` being set in hPanel. | Verify `AUTH_URL`. |
| DEP-1 | Low | CONFIRMED | `npm audit`: 2 high (unzipper Zip Slip, GHSA-2756-j7rr-9464, via `exceljs`). The app only writes XLSX and never unzips user files, so the path is not reachable. | Track an exceljs release; check again if XLSX import is ever added. |
| DEP-2 | Low | CONFIRMED | `next-auth` is a beta pin; three `patches/` tied to exact versions plus `overrides`. A dependency bump can break the Hostinger build. | CI (OPS-1) to catch it; pin the patched packages exactly. |

**For legal review (not engineering decisions):**
- Login makes "açık rıza" (explicit consent) a condition of using the service, which KVKK may not accept as freely given.
- The notice does not name processors (Supabase, R2, the SMTP host, Resend).
- Admin access to private messages is not disclosed.

---

## 7. Performance findings

These are **measured or certain from the code**. No load test was run; the estimates come from row counts per request.

| ID | Sev. | Finding and evidence | Breaks at | Fix |
| --- | --- | --- | --- | --- |
| PERF-1 | High (scale) | Roll call is capped at 1,000 records: `learning/domain/schemas.ts:36` `.max(1000)`. The dialog sends every enrolled participant (`attendance-dialog.tsx:28,42`). | More than 1,000 enrolled: every roll call fails, so attendance, progress and badges stop | Send only changed rows, or accept chunks; upsert in batches |
| PERF-2 | High at 10k / Med at 1k | Whole-table reads on every request: `getAdminTrainings` serialises the full roster once per training (`trainings.queries.ts:167-200`); `listPeople` loads every participant on each student visit to `/participants` (`people.queries.ts:31-36`); `listParticipantsForAdmin` has no pagination (`:76-92`); the admin home loads all teams and candidates only to feed a dialog (`admin/(overview)/page.tsx:36-42`); `getAdminAnalytics` reads all submissions and attendances twice (`analytics.queries.ts:56-89`). | Around 10k: multi-MB payloads, long TTFB and memory spikes for everyone on the single process | Aggregate in SQL (`groupBy`, `_count`); send the roster once; paginate or search lists; load dialog data lazily |
| PERF-3 | Medium | The badge sync after a roll call is a sequential loop of about 5 queries per student (`badges.service.ts:127-130`, triggered at `learning.actions.ts:251`). | 1k participants: about 5k sequential round trips per roll call | Batch the stats with `groupBy`; diff in memory; one `createMany`/`deleteMany` |
| PERF-4 | Medium | `bcryptjs` (pure JS, cost 12) on the only thread: each login costs about 250-400 ms of CPU, and the CSV import hashes 50 rows in parallel (`user-admin.actions.ts:221,246`). | A login burst before a live session, or a 500-row import, stalls every request | Native `bcrypt` or argon2 (threadpool); smaller hash batches |
| PERF-5 | Low | The due-reminder check-then-insert can create duplicate notifications (`due-reminders.service.ts:100-116`). | Two tabs | Advisory lock or a dedupe key |
| PERF-6 | Low | Writes during a GET: `/admin/mentors` → `topUpTemplateSlots()` runs on every view (`weekly-availability.service.ts:70-77`). | — | Run only when the slot window is short |
| PERF-7 | Low | The thread list takes the 100 newest threads by creation date (`messaging.queries.ts:47-51`), so an old thread with a new reply can drop out. | More than 100 threads | Add a `lastMessageAt` column |

**Theoretical:**
- **PERF-8:** the admin home runs about 22 queries in parallel, and no `connection_limit`/`pool_timeout` is set in the URL shown in the README, so there is a risk of P2024 pool timeouts under concurrency.
- **PERF-9:** a roll call writes N upserts in one transaction.
- **PERF-10:** local-disk downloads read the whole file (up to 20 MB) into memory.
- **DB-12:** unbounded growth of `Notification`, `AuditLog` (every login), expired `PasswordResetToken` rows and `LearningActivity`; the audit filter `startsWith "auth."` cannot use the btree index.

**Caching that would actually help:**
- `getProgramLabel()` and `listProgramOptions()` are identical for every user; use `unstable_cache` with a tag.
- `/admin/reports` analytics: about 60 s with invalidation on roll call and grading.
- `getViewer` and `getSessionState` are already memoised per request with `cache()`.

---

## 8. Code quality findings

| ID | Sev. | Finding and evidence | Fix |
| --- | --- | --- | --- |
| CQ-1 | Medium | Two `attendanceRate` functions with different signatures (`learning/domain/attendance.ts:10`, `engagement/domain/badges.ts:59`), plus inline copies of the "exclude EXCUSED" rule in `badges.service.ts:12-16`, `reports.queries.ts:57-58`, `person-card-grid.tsx:183`; the status union is re-declared in four places | One rule in `learning/domain/attendance.ts`; import `AttendanceStatus` everywhere |
| CQ-2 | Low | `average` is defined twice (`analytics.queries.ts:152`, `export-data.ts:18`); the grade-percentage formula is inlined without the `maxScore > 0` guard that `scorePercentage` has (`submission-status.ts:59`) | Shared helpers in `domain/` |
| CQ-3 | Low | Inconsistent scopes: the submission rate counts all enrollments (including suspended accounts) while programme progress counts active ones; `computeStudentStats` (`badges.service.ts:7`) does not exclude DRAFT courses | Same active scope and DRAFT filter everywhere |
| CQ-4 | Low | The badge sync reads outside its transaction, so concurrent syncs can send duplicate notifications (`badges.service.ts:91-122`) | `lockKeys(tx, "badges:<id>")` and compute inside the transaction |
| CQ-5 | Low-Med | `isRestrictViolation` matches a regex on Prisma error text (`src/server/db.ts:20-22`); untested; a Prisma upgrade could turn "refuse because history exists" into a 500 | Unit test; check on every Prisma bump |
| CQ-6 | Low | Mentoring ids are validated with `z.string().min(1)` rather than `recordId()` (`mentoring.actions.ts:85,284,351,431`) | `recordId()` |
| CQ-7 | Low | Unused exports: `ACCEPT_ATTRIBUTE`; `canAccessArea` (used only by its test); several symbols used only inside their own file | Drop them |
| ARCH-1 | Low-Med | Modules depend on each other in both directions: learning ↔ assessment (5/5), learning ↔ engagement, people ↔ administration, identity ↔ engagement | Move quiz-results code into `assessment`; enforce boundaries with ESLint `no-restricted-paths` |
| ARCH-2 | Low | Four route handlers query `db` directly (`api/account/password`, both calendar routes, files/submissions); `demo-accounts.ts:26` reads `process.env` inside `domain/` | Move the queries into `*.queries.ts` |
| ARCH-3 | Medium | `mentoring.actions.ts` (495 lines, 9 actions) implements the session state machine imperatively; `appointment-policy.ts` is untested | Pure `appointmentTransition()` in `domain` with tests; split the file |

**Largest functions:**
- `getAdminAnalytics`: 142 lines
- `getProgramOverview`: 119
- `getInstructorOverview`: 106
- `searchAction`: 101

None of them is pathological.

---

## 9. Database findings

**Done well:**
- `Restrict` on the history relations (attendance, submissions, appointment slots), with conditional `deleteMany` plus `isRestrictViolation` on deletes.
- Partial unique index for one active session per slot.
- Advisory locks sorted by key.
- Conditional claims for approve, cancel, complete, grading and meeting link.
- FK and notification indexes.
- CSV import: chunked and isolated per row.
- Mentoring progress counted through `AppointmentAttendee` rows.

| ID | Sev. | Status | Finding and evidence | Fix |
| --- | --- | --- | --- | --- |
| DB-1 | High | see SEC-1 | RLS missing on 20 tables | RLS migration |
| DB-2 | Medium | CONFIRMED | A student re-upload can wipe a grade: `assignment.actions.ts:29-45` reads the status, then `:61-65` runs an unconditional `upsert` that sets `SUBMITTED, grade: null`. A double submit orphans one file in storage. | `updateMany` claim on `status` + `submittedAt`; create catching P2002; delete the uploaded file when the claim fails |
| DB-3 | Medium | CONFIRMED | `bookForTeamAction` checks only for a team clash (`mentoring.actions.ts:161-167`, `where: { teamId }`), not a mentor clash; `scheduleSessionAction` checks both | `OR: [{ mentorId }, { teamId }]` (one line) |
| DB-4 | Low-Med | CONFIRMED | E-mail unique is case-sensitive (`schema.prisma:113`), while lookups use `mode: "insensitive"`, which can't use the index; `A@x` and `a@x` can coexist | Unique index on `lower(email)` after a duplicate check |
| DB-5 | Low | CONFIRMED | Deleting a team sets `Appointment.team` to null on COMPLETED sessions (`schema.prisma:622`; the guard only covers PENDING/CONFIRMED); deleting a lesson or module cascades progress and quiz attempts; `Certificate.course` is `Cascade` | Snapshot the team name or soft-delete; refuse deletes that have history; `Restrict` on certificates |
| DB-6 | Low | CONFIRMED | Every history relation to `User` cascades. No hard-delete path exists today, but a manual `DELETE` would erase graded work and attendance. | `Restrict` on history FKs |
| DB-7 | Low | CONFIRMED | `saveTeamAction` checks members outside the transaction and without the `admins` lock (`teams.actions.ts:46-51`); a concurrent suspension could leave a suspended user as representative | Re-check under `lockKeys(tx,"admins")` |
| DB-8 | Low | CONFIRMED | Approval and set-meeting-link write the notification outside the status transaction (`mentoring.actions.ts:306/318`, `478/483`); cancel already does it correctly | Wrap both writes in `$transaction` |
| DB-9 | Low | CONFIRMED | `scheduleSessionAction` reuses a slot with the same start and rewrites `endTime` (`:242-245`), changing the duration of cancelled history in exports | Reuse only slots with no appointments |
| DB-10 | High (if unset) | see OPS-5 | Uploads on local disk | R2 |
| DB-11 | Medium | CONFIRMED absence | No backup or restore strategy documented | See section 11 |

**Not verified:** schema-vs-migration drift (it needs a shadow database, which the local setup cannot provide safely).

**Migration practice:** forward-only migrations, applied by hand separately from the code deploy.

---

## 10. Testing gaps

**Today:** 16 test files with 76 tests, all for pure functions.
- **Covered:** RBAC and redirects, credentials, quiz scoring, badges and `badgeChanges`, CSV parsing, file policy, reset tokens, throttle, same-origin, progress, team membership, team brief, `recordId`, `retentionRate`.

**TEST-1 (High): not tested at all.** These are the flows CLAUDE.md treats as invariants:
- `authorize()`: portal split, KVKK consent, throttle, dummy compare.
- The `requireRole` / `sessionVersion` guard.
- All 16 action files, especially:
  - the mentoring state machine and the "PENDING never reaches mentors or participants" rule;
  - notifications only on approval;
  - the badge sync (grant, revoke, manual);
  - CSV import (chunking, invites);
  - grading claims.
- All 9 route handlers: file access rules, the confirmed-only filter on `.ics`, exports, the password change.
- `export-data.ts` and the DRAFT exclusion in reports.

**TEST-2 (Medium): cheap pure-function wins.** Each needs only a test file next to it:
- `appointment-policy.ts`, `availability.ts` (`overlaps`), `weekly-template.ts`;
- `recording.ts`: the URL allowlist, which is security-relevant;
- `attendance.ts`;
- `src/lib/format.ts`: the fixed UTC+3 formatting everything depends on;
- the ICS escaping in `src/lib/calendar.ts`;
- `contact-policy.ts`, `submission-status.ts`;
- `isRestrictViolation`;
- a concurrent-login test for SEC-2.

**TEST-3 (Medium): no tooling for coverage, integration or e2e.**
- No coverage package or threshold.
- No Playwright or Cypress.
- No database-backed tests.

**Regression risk.** Today, a change to the mentoring actions, the badge service or the guard is verified only by hand in the browser.

---

## 11. Production readiness

| Area | State | Finding |
| --- | --- | --- |
| Build | Good | `patch-package` before the build; 1 CPU for Hostinger; PDF fonts in `outputFileTracingIncludes`; security headers |
| CI/CD | Missing | **OPS-1:** no `.github/workflows`, no hooks; pushes to `main` are deployed by hand, and Vitest never runs before a deploy |
| Environments | Weak | **OPS-9:** local and production only; production doubles as the public demo (`db:seed:prod` resets the demo passwords), which contradicts README step 4 |
| Error tracking | Missing | **OPS-2:** `console.*` only; no `instrumentation.ts` / `onRequestError`; error digests shown to users can't be traced |
| Health check | Missing | **OPS-3:** no `/api/health`; a deploy is confirmed by comparing build ids |
| Background work | Fragile | **OPS-6:** 15 `after()` side effects with no retry, so a restart loses badge syncs and e-mails. **OPS-7:** no scheduler, so due reminders depend on dashboard visits and are never e-mailed |
| In-memory state | Single-process only | **OPS-4 / SEC-15:** the throttle store is cleared on every restart or deploy and multiplied if there is more than one worker |
| Uploads | At risk | **OPS-5:** lost on deploy unless R2 or an absolute `UPLOADS_DIR` is set (warned in the UI) |
| Migrations | Manual | Applied from a laptop, separately from the deploy; no expand/contract rule; no rollback |
| Backups and rollback | Undocumented | **OPS-8:** no Supabase backup tier or PITR noted, no `pg_dump`, no restore drill, no "redeploy previous commit" procedure |
| Dependencies | Watch | Next 15.5 (Next 16 is out), Prisma 6 (7 is out), next-auth beta, `npm audit` with 2 high (not reachable); no update policy |
| Local Docker | Dev only | **OPS-11:** `docker-compose.yml` binds Postgres with fixed credentials on all interfaces; bind it to `127.0.0.1` |

**Readiness verdict.** Ready for one cohort of tens to hundreds, with a person watching it. Not ready for unattended operation or growth: nothing tells you it is down or failing, and nothing brings data back.

---

## 12. Technical debt inventory

| Debt | Size | Interest (what it costs to leave it) |
| --- | --- | --- |
| Missing RLS on 20 tables | S | Exposure if the anon key leaks |
| No CI | S | Every push is an unchecked deploy candidate |
| No integration or e2e tests | L | Every change to the auth, mentoring or badge flows is a manual regression check |
| Whole-table queries in reports and lists | M-L | Grows linearly with every cohort |
| Roll-call cap and sequential badge sync | M | Hard failure at about 1k participants |
| No monitoring, health check or backups | S-M | Incidents are found by users; data loss is unrecoverable |
| Duplicated attendance and percentage rules | S | Numbers drift between screens and exports |
| Cross-module cycles; large mentoring actions file | M | Slower, riskier changes in the busiest module |
| Fire-and-forget side effects without reconciliation | M | Silent stale badges and lost e-mails |
| Self-paced course code kept for a DRAFT demo course (player, quizzes, certificates, watch time) | M | Code and attack surface for a feature no participant uses |

**Estimated level: moderate.** The code itself carries little debt. Most of the debt is in missing safety nets (tests, CI, monitoring, backups) and in queries written for one small cohort.

---

## 13. Prioritised remediation roadmap

### P0: Critical (this week)

| ID | Category | Description | Evidence | Business impact | Solution | Complexity | Risks / dependencies |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P0-1 | Security / DB | Verify and enable RLS on all tables | SEC-1, `20261031000000_init/migration.sql` | Password hashes and private messages exposed through the Supabase API | Run the section 5 query; RLS migration via `/db-sync`; revoke anon grants; fix CLAUDE.md | S | Apply with `db:deploy:prod` after approval; the app is unaffected (owner role) |
| P0-2 | Data | Persistent upload storage | OPS-5, `src/server/storage/index.ts:28-49` | Submitted work lost at each deploy | Set R2 `S3_*` in hPanel (or an absolute `UPLOADS_DIR`); consider refusing uploads while storage isn't persistent | S | Files already lost can't be recovered; ask participants to resubmit |
| P0-3 | Ops | Backups and a restore procedure | OPS-8, DB-11 | No recovery from a bad migration or a mistake | Confirm the Supabase backup tier or PITR; scheduled `pg_dump` outside Supabase; R2 versioning; write and test a restore runbook | S-M | Needs access to the Supabase plan |
| P0-4 | Security | Seed must never set a known ADMIN password in production | SEC-5, `prisma/seed.ts`, `demo-accounts.ts:8` | Admin takeover with a password that is in the repo | Fail closed for non-local databases without `SEED_PASSWORD`; check that no demo ADMIN in production uses the default | S | Check production accounts by hand |

### P1: High priority (next 2-4 weeks)

| ID | Category | Description | Evidence | Impact | Solution | Cx |
| --- | --- | --- | --- | --- | --- | --- |
| P1-1 | DevOps | CI on push/PR (validate, typecheck, lint, test, build, `npm audit --omit=dev`); protect `main` | OPS-1 | Unchecked deploys | GitHub Actions with dummy env | S |
| P1-2 | DevOps | Error tracking + `/api/health` + uptime monitor | OPS-2, OPS-3 | Outages found by users | `instrumentation.ts` `onRequestError` → Sentry or similar; `SELECT 1` + build id | S-M |
| P1-3 | Security | Close the login throttle race; trusted IP; per-pair limits | SEC-2, SEC-3, SEC-4 | Brute force / targeted lockout | Synchronous reservation; right-most trusted hop; (email, IP) keys | S-M |
| P1-4 | Security | Bump `sessionVersion` on reactivation and role change | SEC-6, `user-admin.actions.ts:62-71` | Stolen sessions revived | One line + test | S |
| P1-5 | Data | Conditional claim on re-submission; mentor clash in `bookForTeamAction` | DB-2, DB-3 | Lost grades; double-booked mentor | `updateMany` claim; `OR` clash query | S |
| P1-6 | Scale | Remove the roll-call cap; batch the badge sync | PERF-1, PERF-3 | Roll call fails above 1k | Changed-rows-only or chunks; `groupBy` stats | M |
| P1-7 | Testing | Integration tests for `authorize()`, the guard, the mentoring state machine, the badge sync, the file/`.ics` routes; quick domain tests | TEST-1, TEST-2 | Regressions in core invariants | Vitest + PGlite or Testcontainers; mock `requireRole` | L |
| P1-8 | Integrations | Pool and retry invite e-mails; report failures to the admin | API-1, `email/index.ts:41-50` | Imported users never get their invite | nodemailer `pool: true` + rate limit; audit failed sends | S-M |
| P1-9 | Docs | README dev/release workflow; replace the inline production URLs with `db:*:prod`; env fixes | DOC-1, DOC-2 | Secrets in shell history; slow onboarding | Doc edits | S |

### P2: Improvements (1-3 months)

| ID | Category | Description | Evidence | Cx |
| --- | --- | --- | --- | --- |
| P2-1 | Performance | SQL aggregation for reports; paginate or search participant lists; roster once per page; lazy dialog data | PERF-2, ARCH-4 | M-L |
| P2-2 | Performance | Native bcrypt or argon2 | PERF-4 | S-M |
| P2-3 | Ops | Scheduler (Hostinger cron → secret `/api/cron/*`) for reminders, slot top-up, retention, badge reconciliation | OPS-6, OPS-7, DB-12 | S-M |
| P2-4 | Ops | Staging environment; stop using production as the public demo | OPS-9 | M |
| P2-5 | Code | One attendance rule; shared percentage and average helpers; consistent scopes | CQ-1, CQ-2, CQ-3 | S |
| P2-6 | Architecture | Pure `appointmentTransition()` + tests; split `mentoring.actions.ts`; break module cycles; route-handler queries into modules | ARCH-1-3 | M |
| P2-7 | Database | `lower(email)` unique; snapshot the team name on sessions; `Restrict` on history FKs to `User` and on certificates; notification writes in the same transaction; slot reuse fix | DB-4-9 | S each |
| P2-8 | Security | KVKK: audit admin message reads and exports; no consent write on password re-auth; mask e-mails in logs; legal review of the consent basis | SEC-7-9 | S |
| P2-9 | API | Rate limits on messaging, uploads, exports and public certificates; uniform JSON error bodies; S3/Resend timeouts | API-2, API-3, API-5 | S |
| P2-10 | Security | Nonce-based CSP; server-side `mustChangePassword` enforcement | SEC-10, SEC-11 | M |
| P2-11 | Deps | Upgrade plan for Next 16, Prisma 7 and Auth.js stable; pin the patched packages exactly | DEP-1, DEP-2 | M |

---

## 14. Answers and next steps

**1. Is this project production-ready?**
For its current purpose (one bootcamp cohort, watched by its maintainer), yes, provided RLS is confirmed on, uploads go to R2, and backups exist (P0-1 to P0-3). For unattended operation or growth into the thousands, no: there is no CI, no monitoring, no recovery path, and there are scale cliffs.

**2. The five biggest technical risks.**
1. The Supabase REST API on tables without RLS (SEC-1), including password hashes and private messages.
2. Data loss: uploads wiped by deploys (OPS-5) and no backup or restore plan (OPS-8).
3. Roll call and badges failing at about 1k participants (PERF-1, PERF-3), with whole-table pages slowing everyone down beyond that (PERF-2).
4. Changes to core flows ship untested and unchecked: no integration tests and no CI (TEST-1, OPS-1).
5. Silent failures: no error tracking, and fire-and-forget side effects without retry (OPS-2, OPS-6).

**3. What should be fixed immediately?**
P0-1 to P0-4:
- verify and enable RLS;
- configure R2;
- confirm and document backups;
- make the production seed fail closed.

Then the cheap P1 fixes: SEC-6 (one line), DB-2/DB-3 (small race fixes) and the login throttle race (SEC-2).

**4. What could break when the application scales?**
- Roll call above 1,000 enrolled.
- The badge sync time per roll call.
- `/admin/reports`, `/admin/trainings`, `/admin/participants`, `/participants` and the admin home: memory and latency on the only process.
- Login bursts queued behind pure-JS bcrypt.
- 500-invite imports overwhelming SMTP.
- Pool timeouts from about 22 parallel queries per admin page.
- The in-memory throttle as soon as there is more than one process.

**5. The most important architectural improvement.**
Move the heavy and side-effect work off the request path and out of memory:
- aggregate in SQL instead of loading tables;
- run badge, e-mail and reminder work through a scheduled or queued job with retry (a cron-triggered route plus an outbox table is enough on Hostinger);
- keep throttle state in Postgres.

This removes most of the scale cliffs and the silent-failure risks together.

**6. Estimated technical debt level.**
Moderate. Code-level debt is low. Most of it is missing safety nets and queries sized for one small cohort. The P0/P1 list is about 2-4 developer-weeks.

**7. The next 30 days.**
- **Week 1:**
  - P0-1 to P0-4 (RLS, R2, backups and restore runbook, seed hardening);
  - SEC-6, DB-2, DB-3.
- **Week 2:**
  - CI on GitHub Actions and protect `main`;
  - Sentry (or similar) via `instrumentation.ts`;
  - `/api/health` with an uptime monitor;
  - the login throttle fixes (SEC-2/3/4).
- **Week 3:**
  - integration-test harness (PGlite) with the first suites: `authorize()`, the guard, mentoring approval and cancel, the badge sync, the file and `.ics` routes;
  - the quick domain tests (TEST-2).
- **Week 4:**
  - remove the roll-call cap and batch the badge sync (PERF-1/3);
  - SQL aggregation for `/admin/reports`;
  - pagination for participant lists;
  - invite e-mail pooling;
  - README and `.env.example` fixes.

Plan the remaining P2 items against the next cohort's expected size.

## 15. Dependency upgrade plan (P2-11)

Versions on 12 Dec 2026: Next.js 15.5.29 (latest 16.5.x), Prisma 6.19.3 (latest 7.10.x), next-auth 5.0.0-beta.32 (no stable v5). Do one upgrade per branch, each through CI and staging (README) before production, never together.

**1. Prisma 7 (first: biggest change, no dependency on the others).**
- The `prisma-client` generator with an explicit `output` replaces `@prisma/client` imports; every `import ... from "@prisma/client"` (types and enums included) moves to the generated path.
- Queries go through a driver adapter (`@prisma/adapter-pg`). Re-check the Supabase transaction pooler (`pgbouncer=true` today), `connection_limit=1` on the local PGlite database and the pool size on Hostinger.
- `prisma.config.ts` replaces `package.json#prisma` (the seed command) and holds the datasource URLs. `.env` is no longer loaded automatically, so the `:prod`/`:staging` scripts (dotenv-cli) still work, but local commands need `dotenv/config` in the config.
- Error shapes change with adapters: `isRestrictViolation()` (23001 as an unknown request error) and every `P2002` check need tests first. The integration suite covers the RESTRICT and unique-violation paths and is the gate.
- Check `prisma migrate diff --from-url` and `prisma dev` (local PGlite) still work as CLAUDE.md "Database" describes.

**2. Next.js 16.**
- `src/middleware.ts` becomes `src/proxy.ts` (export `proxy`; Node runtime). The nonce CSP and RBAC logic stay; re-check that the request `Content-Security-Policy` header still feeds Next's nonce.
- Turbopack becomes the default for `next build`. Re-test on Hostinger: the `experimental.cpus: 1` setting and the `spawn EAGAIN` process limit may need `--webpack` or new settings.
- Remaining synchronous request-API shims are gone (this code already awaits `params`, `searchParams`, `headers()`, `cookies()`).
- Read the official upgrade guide and run its codemod (`npx @next/codemod@canary upgrade latest`) on the branch. Then check `next.config.ts` (`outputFileTracingIncludes`, `serverActions.bodySizeLimit`, `redirects()`), image defaults and React 19.2 warnings in the browser.
- Before starting, confirm next-auth's peer range accepts Next 16.

**3. Auth (decision, not an upgrade).**
- next-auth v5 has stayed in beta. The Auth.js project is now maintained by the Better Auth team, mainly with security fixes.
- Keep the exact pin `5.0.0-beta.32`. Watch its releases for security fixes, and apply them through CI and staging.
- The app uses only the credentials provider with JWT sessions: `authorize()`, the `jwt`/`session` callbacks, `signIn`/`signOut`, and `auth()` in the middleware and guard. A move to Better Auth is a contained project but touches the most security-sensitive code. Plan it only if next-auth stops getting fixes, and port the integration tests for `authorize()` and the guard first.

**Patched packages.** `patches/` fixes `minimatch` 11.0.10 and `archiver-utils` 2.1.0 / 3.0.4 (via `exceljs` 4.4.0). They are pinned exactly so a minor bump cannot silently skip a patch: patch-package fails the build when a version no longer matches. When exceljs or minimatch move, regenerate the patches (`npx patch-package <name>`). Then probe `/api/admin/exports` live (401 without a session, not 500) and download an XLSX, as CLAUDE.md says.
