# HedeflerBir LMS (app.hedeflerbir.com)

Next.js 15 (App Router, RSC, Server Actions) · strict TypeScript · Prisma 6 + PostgreSQL (Supabase in production) · Auth.js v5 (JWT, credentials) · Tailwind v4 · Radix · Motion · RHF + Zod. UI copy is Turkish. Setup and deployment steps for humans live in README.md. README.md and CHANGELOG.md are English only: quote Turkish UI labels as they appear and add an English gloss ("Bekleyen ödev" (pending assignments)), and keep seeded names and code as they are. This file is the working knowledge for changing the code.

## Commands

```bash
npm run dev          # next dev --turbopack on :3003 (indiecore.ist and invest.gamedev.ist use 3000; .claude/launch.json "web")
npm run lint         # eslint . (must stay at 0 warnings)
npm run typecheck    # tsc --noEmit
npm run build        # patch-package && prisma generate && next build
npx prisma db seed   # idempotent demo seed (see Seed)
npm test             # vitest run: unit tests for the pure domain layer (src/modules/*/domain/*.test.ts)
npm run preflight    # prisma validate + typecheck + lint + test + build: run before every commit

# Production (Supabase), reading .env.hostinger.local through dotenv-cli (--no-expand)
npm run db:status:prod
npm run db:deploy:prod
npm run db:seed:prod   # resets the live demo passwords; only on explicit request
```

Unit tests (Vitest, `vitest.config.ts`) cover only framework-free `domain/` code: RBAC, quiz scoring, badges, CSV import, file policy, reset tokens, login throttle, completion %. Put a `*.test.ts` next to the module; no DB or Next.js runtime in tests. Actions, queries and pages have no automated tests: verify them with `npm run preflight`, then exercise the flow in the browser with the demo accounts.

`postinstall` runs `prisma generate && patch-package`: `patches/minimatch+11.0.10.patch` gives minimatch 11 (forced by `overrides`) the v3-style export ESLint's toolchain expects; keep it when bumping either. The patch replaces the file's last `//# sourceMappingURL` line instead of appending after it, so patch-package recognises it as applied and never adds it twice (a second `export default` breaks ESLint). npm 11's `allow-scripts` may skip `postinstall`: after `npm install`, run `npx prisma generate && npx patch-package` if lint or types fail. `overrides` also pins `effect` (via Prisma 6 / `@hookform/resolvers`) to a patched 3.x, and `glob` to 14.x (CVE-2026-144291; exceljs 4.4 → archiver/rimraf still ask for glob 7). `patches/archiver-utils+2.1.0.patch` and `patches/zip-stream++archiver-utils+3.0.4.patch` make archiver-utils load glob only inside `expand()`, which exceljs never calls: with the override alone, the live `/api/admin/exports` returned 500 for every request (the whole route failed to load on Hostinger) although it worked locally. rimraf 2 already treats glob as optional. `npm run build` runs `patch-package` first because Hostinger (like npm 11's `allow-scripts`) may skip `postinstall`. The export route loads its writers (`csv`/`xlsx`/`pdf`) lazily after the auth check and logs `[exports] … failed` with the error, so one broken format can't take down the others. After touching exceljs, archiver or the overrides, probe `/api/admin/exports` live without a session (expect 401, not 500) and download an XLSX. `npm audit` is clean. The `db:migrate` / `db:push` scripts exist but don't fit this setup (see Database).

Slash commands in `.claude/commands/`: `/preflight` (release checklist), `/db-sync <name> [--prod]` (schema change → migration with RLS → local → optional Supabase), `/seed-lms [--prod]`, `/guncelle <request>` (plan → approval → apply → test → commit; shared unchanged with the other projects). Where `/guncelle`'s generic steps differ, this file wins: database changes are Prisma migrations via `/db-sync` (not `migrations/YYYY-MM-DD_*.sql`), verification is `npm run preflight` plus the demo accounts in the browser, and push/deploy stay the user's call.

Project agents: `.claude/agents/ui-ux-architect.md` (design authority for visual changes, new components, layouts and UI audits; maps the brief-style names to the existing components and routes) and `.claude/agents/backend-architect.md` (schema, migrations, server actions, route handlers and queries: zero data loss, onDelete and team/representative invariants, `requireRole` + Zod + ownership in every action, audit, N+1). Project skills: `.claude/skills/ui-ux-pro-max/` (UI UX Pro Max v2.15.0) plus its 6 helper skills from the same repo (nextlevelbuilder/ui-ux-pro-max-skill @ 6ae86f6, copied as-is): `banner-design`, `brand`, `design`, `design-system`, `slides`, `ui-styling`; plus `.claude/skills/design-taste-frontend/` (tasteskill v2, Leonxlnx/taste-skill, pinned in `skills-lock.json`; its scripts write to `.taste-skill/`, which is git-ignored and ESLint also ignores). Search scripts run with `python .claude/skills/ui-ux-pro-max/scripts/search.py "<query>" --domain <ux|style|color|...>`; on this machine `python3` is the Windows Store stub, so the SKILL.md files (and `design/references/*.md`) use `python`. Re-apply that edit if the skills are ever updated. The `design` logo/icon/CIP generators call Gemini, Atlas Cloud or MuAPI with keys from their own `.env` or `~/.claude/.env`; none are set, and they never read the project's env files. `.claude/skills/**` is vendored third-party code: ESLint ignores it, never lint-fix or refactor it. Treat all their output as suggestions: this file's conventions (tokens, brand palette, `components/ui` primitives, lucide icons, Turkish copy) win over their defaults, and `ui-styling`'s shadcn/Tailwind-config scripts must not overwrite our components or add a `tailwind.config.ts`.

Knowledge graph: `/graphify` (user-level skill) writes `graphify-out/`, which is git-ignored and local only; when it exists, query it first for architecture questions. `.graphifyignore` keeps `.claude/` and `.agents/` (third-party skill docs) out of the graph; all code is still read.

## Guardrails

- **Secrets**: `.env.hostinger.local` holds production credentials (Supabase password, `AUTH_SECRET`, `SEED_PASSWORD`). Never read, print, grep, copy or edit it; a PreToolUse hook (`.claude/hooks/protect-secrets.mjs`) and permission deny rules block it. Use the `:prod` npm scripts, which load it without echoing. Mask connection strings (`//user:***@host`) in any output. `.env`, `.env.*.local` stay git-ignored; never commit env values or paste them into code, docs or chat.
- **Production database**: no destructive SQL (`DROP`, `TRUNCATE`, mass `DELETE`) and no `prisma db push` / `migrate reset` against Supabase. Schema changes go through a migration file (`/db-sync`). `db:deploy:prod` and `db:seed:prod` only after the user confirms in chat.
- **Live site**: never type production passwords into app.hedeflerbir.com; verify live with unauthenticated probes and leave logged-in checks to the user.
- **Deploys** are the user's action in hPanel; never push to `main` without being asked.
- **Auth**: keep `requireRole` + ownership checks in every action, the `sessionVersion` revocation in `guards.ts`, and the portal split (`/login` for STUDENT/ADMIN, `/expert-login` for INSTRUCTOR/MENTOR). Never log passwords or tokens; login diagnostics log reasons and masked e-mails only (`maskEmail`). `authorize()` throttles failed logins in memory (`identity/domain/login-throttle.ts`: 10 per e-mail, 30 per IP in 15 minutes, `auth.login_locked` audit event); keep the check in `authorize()` so direct POSTs to the Auth.js callback are covered too. E-mail fields are `z.string().trim().toLowerCase().pipe(z.email())`: Zod 4 validates `z.email().trim()` before trimming.

## Architecture

DDD bounded contexts in `src/modules/<context>/{domain,application,ui}`:

| Context | Owns |
| --- | --- |
| `identity` | login portals (+ required KVKK consent checkbox, enforced in `authorize()` as `kvkkConsent`, `kvkkConsentAt`), first-login password reminder (`mustChangePassword`), RBAC (`domain/access-policy.ts`), profiles, password reset, invites, demo accounts |
| `learning` | courses/programmes, live trainings (`trainings.queries.ts`, `training-admin.actions.ts`), attendance, module/lesson curriculum, course player, certificates |
| `people` | person cards + detail modal (`PersonCardGrid`: `PersonSummary` = school/department/about, `PersonRecord` = the admin's full view), teams with representative (`/admin/teams`), manual badge award |
| `assessment` | quizzes (scoring in `domain/quiz.ts`), quiz runner/editor |
| `assignments` | assignments, submissions, grading desk, feedback history, file policy |
| `mentoring` | mentor slots, weekly availability template, appointments |
| `messaging`, `notifications`, `engagement` | threads, bell popover, badges, announcements |
| `administration` | users, CSV import, analytics, exports, audit log, support |
| `search` | command palette search action |

- `domain/`: pure TypeScript, no framework or Prisma imports (Zod is fine). Business rules and labels live here.
- `application/*.queries.ts`: `import "server-only"`, read models. `*.actions.ts`: `"use server"`, return `ActionResult` (`ok`/`fail` from `src/lib/action-result.ts`) and never throw for user errors. `*.service.ts`: server-only helpers shared by actions (e.g. `course-completion.service.ts`).
- Every action starts with `requireRole(...)` (`src/server/auth/guards.ts`) and re-checks ownership in the Prisma `where` (instructor owns the course, student is enrolled). Middleware RBAC (`src/middleware.ts` → `resolveAccess` in `access-policy.ts`) is not enough.
- `src/app/**` pages stay thin: fetch via queries, render module UI. Page files may not export non-page constants.
- Infrastructure ports in `src/server/`: `db.ts`, `config.ts` (`configured()` treats empty, `disabled`, `none`, `-` as unset so hPanel can't force a broken integration; `appBaseUrl()` from `AUTH_URL`), `storage/` (S3/R2 when `S3_*` are real values, else local disk `UPLOADS_DIR`), `email/` (own SMTP server via nodemailer when `SMTP_HOST` is set, else Resend; neither: dev prints to console, production skips; `emailDeliveryConfigured()`; nodemailer 10 is pinned for Auth.js's unused optional peer via `overrides`), `audit.ts` (`recordAudit`, never throws), `export/` (CSV/XLSX/PDF, fonts in `pdf-fonts.ts`).
- Uploaded files are served only through auth-checked routes (`/api/files/submissions/[submissionId]`, `/api/files/avatars/[...path]`). Submissions max 20 MB (`assignments/domain/file-policy.ts`; `serverActions.bodySizeLimit` is `21mb` to fit it).

### Where things already are (extend these; don't create parallel models or routes)

Feature briefs often use generic names. They map to existing pieces:

| Brief says | Actually is |
| --- | --- |
| `CourseEnrollment` | `Enrollment` (+ `status`, `completedAt`) |
| `AssignmentSubmission` (PENDING/REVIEWED/REJECTED) | `Submission` (SUBMITTED/GRADED/RETURNED) + `AssignmentFeedback` history |
| `MentorshipSession` | `Appointment` on a `MentorSlot` for a team (`teamId`); admin creates it `PENDING` (`scheduleSessionAction` any date/time, or `bookForTeamAction` on an open slot) and `approveAppointmentAction` ("Onayla") makes it `CONFIRMED`. `sessionUrl` = `meetingLink`, `adminNotes` admin-only |
| `MentorProfile` | `Profile` (`title`, `expertiseArea`, `socialLinks`) + `MentorAvailability` (meeting link is per appointment, not on the profile) |
| `LiveTraining` / `Training` | `CourseSession` (+ `instructorId`, `topics` one per line, `badgeCode`) in a published course (programme) |
| `TrainingAttendance` | `SessionAttendance` (PRESENT = training completed) |
| `TrainingAssignment` | `Assignment` with `sessionId` (uploaded on `/trainings/[sessionId]`) |
| `isSuspended` | `User.isActive = false` (blocks login; `sessionVersion` revokes sessions) |
| `about` / `Hakkımda` | `Profile.bio`; `school`, `department`, `city`, `goals` live on `Profile` (not `User`) |
| `Team.targetProblem` / `representativeId` | `Team.focusArea` ("Projede çözmek istediğiniz sorun") and `Team.representativeId` (unique; a coordinator, not a leader) |
| "Program" / `/admin/courses` | removed from the UI (`next.config.ts` `redirects()` sends it to `/admin/trainings`); trainings go into one programme course (`program.service.ts`, slug `hedeflerbir-2026`) |
| `db push` | a migration file (`/db-sync`) |
| `/student/courses/[slug]/player` | `/courses/[slug]?lesson=<id>` |
| `/expert/grading` | `/instructor/assignments/[assignmentId]` (grading desk) |
| `/mentors/booking` | admin-only: `/admin/mentors` (`MentorDirectory` modal + `slot-picker.tsx`, booking for a team); students see `/mentors` cards, `/mentors/[mentorId]` redirects there (`next.config.ts`) |
| course builder | `/instructor/courses/[courseId]` "Müfredat" tab (`curriculum-builder.tsx`) |
| `src/actions/...` | `src/modules/<context>/application/*.actions.ts` |
| `updateLessonProgress` | `saveLessonProgressAction` / `markLessonCompleteAction` → `completeLesson()`; % via `lessonCompletion()` |

Routes by role:

- **Student**: `/dashboard` (KPI strip: attendance %, completed sessions, pending assignments, badge score; next live session with countdown and join link, training timeline, team + approved session card, badge showcase, task list), `/trainings` (live-training calendar, Tamamlandı/Tamamlanmadı) and `/trainings/[sessionId]` (topics, link, assignment upload), `/assignments` (to-do list linking to the training), `/team` (Ekibim, read-only: problem, representative, members), `/participants` (all participants as cards), `/mentors` (mentor cards + the team's approved sessions; no calendar, `/mentors/[id]` redirects), `/profile` (attendance, 9 badges).
- **Instructor**: `/instructor` (KPI ribbon: teaching hours, participant engagement, awaiting review, next class; grading table `grading-drawer.tsx` that grades in a side sheet with the file preview, class prep card with roll call), `/instructor/students` lists every participant as person cards; roll calls via `attendance-dialog.tsx`. Grading access = course owner or the training's own instructor (action, desk query and file route).
- **Mentor**: `/mentor` (KPI strip: next session, upcoming, completed with "+N bu ay", open session times; approved sessions + "Seans raporu" `ProgressRing` of completed vs planned); appointment cards show the team brief (representative, members, problem), folded into "Ekip özeti" on later cards of the same team (`repeatedBriefIds`); only approved sessions (PENDING never reaches mentor or team views); no booking. The mentor views and sets each session's meeting link (`MeetingLinkField` → `setMeetingLinkAction`, team notified).
- **Admin**: `/admin` (quick-action bar: new training, new team, CSV import, report export, announcement; 4 KPI cards with weekly trends; weekly calendar; action desk with teams lacking a representative, pending sessions and suspended accounts with "Etkinleştir"), `/admin/users` (single create + CSV import, suspension, "Şifre sıfırla"), `/admin/participants` (cards with the full profile record + badge toggles + "Şifre sıfırla"), `/admin/teams` (members multi-select, representative, problem), `/admin/trainings` (training cards + Eğitmenler cards with "Şifre sıfırla" in the drawer; no programme picker), `/admin/mentors` ("Yeni seans", pending sessions with Onayla, approved/past sessions, mentor availability), `/admin/reports` (demographics, attendance, mentoring, expertise, export via `/api/admin/exports` (`export-builder.tsx`); `/admin/exports` redirects here), `/admin/audit`.
- Also: `/courses` (student's enrolled courses), `/assignments/[assignmentId]` (non-training assignment detail; training assignments redirect to `/trainings/[sessionId]`), `/instructors/[instructorId]`, `/mentor/availability` (weekly planner), `/mentor/appointments` (Yaklaşan/Geçmiş), `/instructors` (student view of instructors), `/instructor/courses` (Eğitimlerim) and `/instructor/assignments` (Ödev & Puanlama list), `/admin/support` (Destek Masası); every role has its own messages (`/messages`, `/<role>/messages/[threadId]`) and profile page. Nav items live in `config/navigation.ts` (`also` adds unlisted prefixes such as `/courses` to an item's active state and breadcrumb; retired routes are `redirects()` in `next.config.ts`, not stub pages). Calendar `.ics` downloads (`AddToCalendar`): `/api/calendar/session/[sessionId]`, `/api/calendar/appointment/[appointmentId]`. Cmd/Ctrl+K palette in every shell (`components/layout/command-palette.tsx`).

### Key flows

- **Live-training programme**: the student experience is live trainings; progress = PRESENT attendances / trainings in enrolled, non-DRAFT courses (`trainingCompletion`). Every training query filters `course.status != DRAFT`; the self-paced Next.js demo course is seeded as DRAFT and hidden. Creating a training notifies enrolled students.
- **Badges** (`engagement/domain/badges.ts`, 9 total): 6 training badges earned by attending the training with that `badgeCode`, 3 mentoring badges for the 1st/2nd/3rd completed team session, plus admin manual award/revoke (`setBadgeAction`). `awardBadgesSafely` runs after attendance and session completion (whole team). Completed sessions count through `AppointmentAttendee` rows (the contact plus the team's active members, written by `completeAppointmentAction`), never through the student's current `teamId`, so changing teams keeps earned progress. Exports count the same rows.
- **Teams**: `User.teamId` + `Team.representativeId`; only admins edit them (`saveTeamAction` moves members between teams and clears a moved representative). `deleteTeamAction` refuses a team with PENDING or CONFIRMED sessions; `deleteTrainingAction` refuses a training with roll calls or submissions (history would be lost). The representative is the session contact (`Appointment.studentId`). Everyone may message everyone (`contact-policy.ts`).
- **Mentor sessions**: notifications and e-mails go out on approval, not on creation; cancelling a PENDING session notifies no one, cancelling an approved one notifies the mentor and every active team member except the person who cancelled (an admin cancellation e-mails both sides). Status changes are conditional `updateMany` claims, and `scheduleSessionAction` re-checks clashes inside its transaction. Approval requires the mentor to still be an active MENTOR. Queries for mentors/students filter `CONFIRMED`; reports and the admin week calendar ignore PENDING.
- **Programme enrollment**: `enrollInProgram()` enrolls new participants (single create, CSV import) and, on every new training, all active participants; trainings stay enrollment-based.
- **Password reset**: `/forgot-password` (`?portal=expert` from `/expert-login`, so "Girişe dön" returns there) → `requestPasswordResetAction` issues a 30-minute single-use token in `after()` (case-insensitive lookup; the same answer whether or not the account exists) and audits `auth.password_reset_requested`; a provider error is logged with the masked e-mail and audited as `auth.password_reset_email_failed` (it can't reach the form without revealing the account). In production without `SMTP_HOST` or `RESEND_API_KEY` (`emailDeliverySkipped()`) the form says e-mail is unavailable and to ask an admin, instead of promising a link. Fallback: the admin's "Şifre sıfırla" (`resetUserPasswordAction`, `AdminPasswordResetDialog`) sets an admin-typed or generated temporary password (bcrypt 12), sets `mustChangePassword`, bumps `sessionVersion`, voids open reset links and audits `user.password_reset_by_admin`; the password is shown once, never stored or logged. Not for the admin's own account (profile page).
- **First login**: admin-issued passwords set `mustChangePassword`; the shell shows `PasswordReminder` until any password change clears it ("Anladım" hides it per browser session).
- **Password change** (profile page) is the route handler `POST /api/account/password` (same-origin check), not a server action: it bumps `sessionVersion` (other devices are signed out) and issues this browser a fresh token via `signIn`. In a server action, `auth()` refreshes the cookie, Next.js re-renders the page in the action's response with the old token, and the guard logs the user out.
- **Lesson completion** always goes through `completeLesson()`; it upserts `LessonProgress`, and when the last lesson is done it marks the enrollment `COMPLETED`, issues the `Certificate` and notifies. Videos complete at 90% watched, quizzes when passed, assignment lessons on submission (plus backfill when a lesson is linked to an already-submitted assignment), articles/live sessions/embedded videos via the manual button.
- **Course page** `/courses/[slug]`: lesson-based courses render the player and redirect to a canonical `?lesson=<id>` (otherwise completing a lesson re-renders and jumps to the next one). Courses with no lessons fall back to the legacy session view.
- **Certificates**: `/api/certificates/[code]` (PDF, public by code) and `/verify/[code]` (public, outside every RBAC area).
- **Mentor availability**: weekly `MentorAvailability` ranges generate `MentorSlot`s (`generated: true`) on a rolling 28-day window; `topUpTemplateSlots()` runs when students browse mentors. Never delete slots that have appointments (cancelled ones are history). Slots an admin creates for one session (`scheduleSessionAction`) are `adHoc: true` and stay closed when that session is cancelled; only mentor-published slots reopen.
- **Due reminders**: there is no scheduler; the student `/dashboard` runs `remindDueAssignments()` (`assignments/application/due-reminders.service.ts`) in `after()`, one notification per (student, assignment) due within 48 hours and not yet submitted.
- **Audit**: add new event names to `modules/administration/domain/audit.ts` and call `recordAudit` after the mutation.
- **CSV user import** (`importUsersAction`, parser in `administration/domain/user-import.ts`): loose TR/EN headers, optional `rol` and `sifre` columns, max 500 rows, written in chunks of 50 with per-row error isolation. Rows with a password are bcrypt-hashed (cost 12); rows without get a 72-hour set-password invite (reuses the reset-token flow), e-mailed or, without an e-mail provider, returned as links for the admin. Template: `public/templates/kullanici_yukleme_sablonu.csv`. Existing e-mails are skipped, never overwritten.

## Database

- Schema: `prisma/schema.prisma`; `DATABASE_URL` for queries, `DIRECT_URL` for migrations.
- **Creating migrations**: `prisma migrate dev` fails against the local PGlite DB (shadow DB error `type "Role" already exists`). Generate the SQL by diffing instead:
  ```bash
  npx prisma migrate diff --from-url "$DIRECT_URL" --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/<timestamp>_<name>/migration.sql
  npx prisma migrate deploy
  ```
- **Every new table needs** `ALTER TABLE "X" ENABLE ROW LEVEL SECURITY;` appended to its migration. Supabase exposes `public` via its REST API; the app connects as the table owner, so RLS without policies only locks out anon access. All current tables have RLS on.
- Production migrations are applied from a local machine with `npm run db:deploy:prod` (check first with `db:status:prod`); the Hostinger build does not run them.
- Local DB: `npx prisma dev --name hedeflerbir --detach` (PGlite on localhost:51214). `DATABASE_URL` needs `&connection_limit=1&pgbouncer=true`. If it stops answering: `npx prisma dev stop hedeflerbir`, then start again (a stale lock file is common).
- Windows: stop the dev server (and orphan node processes) before `prisma generate` / `npm install`, or the engine DLL rename fails with EPERM.

## Seed

`prisma/seed.ts` is idempotent (upserts by natural keys; quiz questions are only created when the quiz has none). `seedProgram` adds Takım Atlas/Nova, two passwordless demo teammates, the `hedeflerbir-2026` programme with 6 badge trainings, roll calls, a training assignment, a completed team mentoring session and earned badges. It also resets the four demo accounts' passwords to `SEED_PASSWORD` (default `HedeflerBir2026!`) on every run. It refuses `NODE_ENV=production` unless `SEED_ALLOW_PRODUCTION=true`. Demo accounts are defined once in `src/modules/identity/domain/demo-accounts.ts`; the login pages show "Demo ... Doldur" buttons only outside production (or with `DEMO_LOGIN_ENABLED=true`). The production `SEED_PASSWORD` lives in the git-ignored `.env.hostinger.local`; never copy it into tracked files. The seed table prints the password only when it is the default; a custom one shows as `SEED_PASSWORD`.

## Deployment (Hostinger Node.js app)

- Deploys are triggered manually in hPanel from `main` of `deveciozgur/hedeflerbir-lms` (renamed from `deveciozgur/hedeflerbir`, whose URL now redirects); env vars are set in hPanel. The repo name differs from the folder name (and is what the desktop sidebar shows). hPanel is linked to the repo: after any rename, check hPanel's repository link before the next deploy.
- `next.config.ts` builds with `experimental.cpus: 1` and no webpack build worker: the shared host's process limit otherwise kills static generation with `spawn EAGAIN`. Don't remove it (`NEXT_BUILD_CPUS` overrides the count on other hosts).
- Every route that renders a PDF must list its fonts/assets in `outputFileTracingIncludes`.
- A failed build keeps the previous version live; confirm a deploy by hitting a route that only exists in the new code.
- Each deploy publishes into a fresh version folder. Until `S3_*` (R2) or an absolute `UPLOADS_DIR` outside the app folder is set in hPanel, uploaded files (submissions, avatars) are lost on the next deploy. E-mail goes out through the own SMTP server (`SMTP_*` set in hPanel; real delivery confirmed on 8 Dec 2026); without `SMTP_HOST` or `RESEND_API_KEY` e-mails are skipped and invites fall back to links.

## Conventions

- Turkish UI copy; no em/en dashes in UI text; time ranges as `14:00 - 15:00`. Dates/times only via `src/lib/format.ts` (Europe/Istanbul, fixed UTC+3); `formatFullDate` when the year matters.
- Design tokens only (`bg-surface-raised`, `text-subtle`, `border-border-strong`, `bg-brand/10`, ...), light default + `.dark`; there is no `tailwind.config.ts` (Tailwind v4 theme lives in `globals.css`). Surfaces (v3, slate): page `#F8FAFC` (never raw white) / navy `#0B0F17`; cards opaque white + xs shadow / slate-900/60 + blur, no shadow; the border firms up on hover (`surfaceClass`, border-only transition so theme switches don't flash). Brand palette in `globals.css`: primary `--brand` `#008374` (teal), accents `magenta` `#b41c83`, `cyan` `#01bbbe`, `amber` `#ffa200` (`bg-magenta`, `text-cyan`, ...) for badges, charts and status, not for primary actions. Text tokens meet WCAG AAA (7:1) on page and card surfaces in both themes: use `text-brand-soft` / `text-magenta-soft` for coloured text (raw `text-brand` / `text-magenta` only for icons, dots, fills); white on `#008374` buttons is AA (4.7:1). Emails/PDFs hardcode `#008374`.
- App shell: collapsible sidebar (`shell-sidebar.tsx`, state in the `SIDEBAR_COOKIE` read on the server; shared constants live in `config/navigation.ts`, never in a "use client" module a server component imports), header breadcrumb (`breadcrumbs.tsx`, from the nav config) and the programme label (`getProgramLabel`). KPI trend pills (`StatTile` `trend`) show real counts ("+3 bu hafta"), never invented percentages.
- Dashboards are 12-column bento grids (`components/ui/bento.tsx`: `BentoGrid` + `BENTO_SPAN`); each instructor/mentor/admin panel home lives in an `(overview)` route group (the student `/dashboard` is its own segment) so its `loading.tsx` (`components/layout/dashboard-skeleton.tsx`) mirrors the same boxes without covering the panel's other pages. Metrics use `font-mono tabular-nums`; `StatTile` tones: teal primary, cyan secondary, amber pending/upcoming, magenta alerts.
- People are shown as compact cards (`PersonCardGrid`: 1/2/3/4 columns, avatar, name, role tag), never tables; details open in a right-side `SheetContent` (`components/ui/dialog.tsx`) with school, department, about and the message form. Page titles are `text-lg`, card titles `text-sm`. Grading feedback is Markdown (rendered via `markdown.tsx`).
- Server pages pass actions to client components as server-action references (`action.bind(null, id)`), never inline closures (Next.js throws "Functions cannot be passed directly to Client Components"). Focus ring: `focusRing` from `src/lib/utils.ts` (`outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background`; `focusRingPopover` inside sheets/dialogs, `focusRingInset` for full-bleed rows), not a copied string. Icons: lucide-react.
- Reuse `components/ui` primitives (Button, Card/`surfaceClass`, Dialog, FormField, Badge, EmptyState, ConfirmActionButton, SegmentedLinks, Markdown, AddToCalendar). Render user Markdown only through `components/ui/markdown.tsx` (no raw HTML).
- Client components stay small leaves; pass Lucide icons to client components as elements, not component references.
- Hydration: relative times ("3 saat önce") in client components go through `components/ui/relative-time.tsx`; never read `Date.now()` in a `useState` initializer (set it in an effect). Give `DndContext` a stable `id` (`useId`); header widgets that render Radix overlays mount after hydration (`command-palette.tsx`, `user-menu.tsx`), otherwise their ids drift and React reports a mismatch.
- ESLint (`@next/next`) rejects variables named `module`; use `courseModule`.
- Commits: English Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`), summary line then what and why, ending with the `Co-Authored-By` trailer; commits before 6 Dec 2026 partly use plain summaries. Add a short dated entry to `CHANGELOG.md` (newest first) with every user-visible change.
- Git: there is no global identity on this machine; commit with `git -c user.name="HedeflerBir" -c user.email="info@gamedev.ist" commit ...`. The `gh` CLI is not installed; check GitHub with `git ls-remote` or unauthenticated `curl`.
- Editing on Windows: prefer the Edit/Write tools. Python run from a Git Bash heredoc can mangle `\uXXXX` escapes and backslashes in the text it writes; put multi-line edit scripts in a file instead.
