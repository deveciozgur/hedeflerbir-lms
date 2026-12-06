# Changelog

All notable changes to HedeflerBir LMS (app.hedeflerbir.com). Newest first. Entries before 6 Dec 2026 are summarized from the git history by week; see `git log` for every commit.

## 2026-12-06

- fix(security): failed logins are throttled (10 per e-mail, 30 per IP within 15 minutes), with the message "Çok fazla başarısız giriş denemesi..." (too many failed login attempts) and an `auth.login_locked` audit event ("Giriş geçici olarak kilitlendi" (login temporarily locked)). Login logs mask e-mail addresses.
- fix: e-mail addresses with surrounding spaces (a mobile keyboard's trailing space, `ad, soyad, e-posta` CSV files) were rejected as invalid on login, password reset, user creation and CSV import; they are now trimmed before validation.
- chore(deps): security fixes: next 15.5.29, cross-spawn 7.1.2, minimatch 11.0.10 (patch regenerated and made idempotent), effect 3.22.6 via `overrides`; minor/patch updates within the existing ranges. Remaining: `glob` via `exceljs` (moderate, no upstream fix).
- chore: local dev server moved to port 3003 (3000 is used by other local projects); update `AUTH_URL` in your `.env`.
- test: Vitest unit tests for the domain layer (`npm test`, also part of `npm run preflight`).
- chore: `/guncelle` command (`.claude/commands/guncelle.md`): plan, approval, small steps, test, commit. In this project database changes go through Prisma migrations (`/db-sync`), not hand-written SQL files (see CLAUDE.md).
- docs: CHANGELOG.md started with a weekly summary of the history; commit messages are English Conventional Commits.
- docs: CLAUDE.md maps "mentor booking" to the admin-only `/admin/mentors` directory; students see only the `/mentors` cards.

## 2026-11-30 to 2026-12-01

- docs: README.md is English only (the Turkish copy was removed).
- chore: GitHub repo renamed to `deveciozgur/hedeflerbir-lms`; the old URL redirects.

## 2026-11-14 to 2026-11-24

- chore: UI UX Pro Max helper skills (`banner-design`, `brand`, `design`, `design-system`, `slides`, `ui-styling`) and the design-taste-frontend skill added under `.claude/skills/`.
- chore: `/ui-showcase` dev-only preview of six dashboard concepts (404 in production).
- chore: graphify knowledge graph output (`graphify-out/`) and `.taste-skill/` kept out of git.
- docs: CLAUDE.md brought up to date with every route, the upload and file-serving rules, due reminders and the build settings.

## 2026-11-02 to 2026-11-03

- feat: enterprise SaaS dashboards for all four roles: slate/navy tokens, collapsible sidebar with breadcrumbs, KPI tiles with real weekly trends, a student "Bekleyen ödev" (pending assignments) KPI, instructor grading drawer with file preview, admin action desk with suspended accounts.
- feat: teams with representatives, admin-managed mentorship sessions (pending, then approved), participant detail drawers; the legacy "Programlar" (Programmes) UI was removed.
- refactor: bento grid dashboards and HedeflerBir brand palette across the platform.

## 2026-10-31 to 2026-11-01

- feat: live trainings with attendance and badges, person cards, revised role panels and brand palette.
- feat: bulk CSV user import hardened (chunked writes, per-row errors, invites); Claude Code automation (slash commands, secret-protection hook).
- feat: core LMS: courses, assignments, quizzes, mentorship; idempotent demo seed with dev-only demo logins; light and dark themes.
- chore: Hostinger deploy hardening (env fallbacks, limited build workers), Supabase `DIRECT_URL` for migrations, dependency vulnerability fixes.
