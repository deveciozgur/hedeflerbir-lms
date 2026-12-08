# Changelog

All notable changes to HedeflerBir LMS (app.hedeflerbir.com). Newest first. Entries before 6 Dec 2026 are summarized from the git history by week; see `git log` for every commit.

## 2026-12-08

- refactor: CSV user import creates all invite links in one database write instead of one per row (up to 500), and linking an assignment lesson to an already-submitted assignment completes it for the submitters ten at a time instead of one by one. Record ids passed to server actions are now validated (`recordId` in `src/lib/ids.ts`); an invalid id gets the usual "not found" answer.
- fix(security): changing the password on the profile page is now throttled like the login: after 5 wrong "Mevcut şifre" (current password) entries in 15 minutes the form answers "Mevcut şifre çok kez hatalı girildi" (current password entered wrong too many times) and waits 15 minutes, so someone holding a signed-in session can't guess the password there. The lock appears in the audit log as "profilden şifre değiştirme 15 dakika kilitlendi" (profile password change locked for 15 minutes).
- fix: simultaneous clicks no longer leave inconsistent data. Two admins booking the same mentor or team at the same time can no longer create overlapping sessions; two graders (or a grader and a student re-uploading) can no longer overwrite each other's review, and the second one sees "Bu teslim az önce güncellendi" (this submission was just updated); two admins can no longer suspend or demote each other at the same moment and leave no active admin; a double click or a second tab can no longer open an extra quiz attempt past the retry limit or score the same attempt twice; and a meeting link can no longer be set on a session that was cancelled or completed a moment earlier.
- feat(admin): "Denetim Kayıtları" (audit log) now records what completion, badges and reports are built on: trainings created and edited, roll calls (present / absent / excused counts), grades and revision requests, mentoring sessions scheduled, approved, cancelled and completed, and password changes on the profile page. Two new filters, "Eğitim" (trainings) and "Mentorluk" (mentoring), show them together.
- fix: on the instructor home, programme trainings no longer show a "Yoklama" (roll call) button that led to a "Sayfa bulunamadı" (page not found) page; the roll call is the "Hızlı yoklama" (quick roll call) card once the class has started. This came with the instructor permission fix earlier today.
- fix: a submission whose file is missing (uploads are lost on every deploy until external storage is set) now answers "Dosya bulunamadı" (file not found, 404) instead of a server error, and the file preview no longer fails with a 500. The password change no longer fails with a server error on requests with an unusual `Origin` header.

- fix: session history is now protected by the database itself, not only by the app. Roll calls, graded submissions and mentoring sessions can no longer be deleted as a side effect of deleting a training, an assignment or a mentor's session time; a training that gets a roll call (or a team that gets a session) at the moment an admin deletes it is kept, with the usual explanation. A mentor session time can hold only one pending or approved session, and a new session always starts as pending approval unless the code says otherwise.

- fix: teams stay consistent when an admin changes an account. Suspending a team representative removes them as "Ekip temsilcisi" (team representative) but keeps them in the team, so reactivating restores their place; a participant moved to another role (mentor, instructor, admin) leaves their team. Before, a suspended or former participant kept showing as the representative on mentor cards, "Ekibim" (my team) and the admin pages. The audit log shows "ekipten çıkarıldı" (removed from team) or "ekip temsilciliği kaldırıldı" (representative role removed). A one-off migration fixes teams left inconsistent by earlier changes; it changes nothing on clean data.

- fix(security): an instructor no longer has rights over other instructors' trainings. The shared programme course was recorded under whoever created the first training, and that "course owner" rule let them grade and download submissions, take roll calls, edit and announce in every training of the programme. Programme trainings now belong only to their own instructor; course ownership still applies to other courses. The programme no longer appears under that instructor's "Eğitimlerim" (my courses), and their role can be changed again. Students only get calendar files for published trainings, and a training's own instructor can download its calendar file.
- chore: `.claude/agents/backend-architect.md`, the backend and database agent (zero data loss, onDelete and team invariants, action contract).

## 2026-12-07

- fix(ui): while a page loads, the placeholder now has the same shape as the page on the training detail, the instructor's course management and grading desk, "Raporlar" (reports), "Müsaitlik" (availability) and the public certificate check, so nothing jumps when the content arrives. The weekly planner's help text says "seans saatleri" (session times) instead of "slot".
- fix(ui): the keyboard focus ring looks the same everywhere: the menu collapse button, links in the person sheet, the badge toggles, the quiz and lesson editors and the "KVKK" link on the login pages now show the full ring instead of a thinner one that was partly hidden by the element's own border; the dashboard's timeline cards draw it inside the card so the scroll strip no longer cuts it off.
- feat(ui): the mentor home now opens with a KPI strip like the other panels: next session (time, day and team), upcoming sessions, completed sessions with "+N bu ay" (this month), and open session times (highlighted when there are none). When the same team has several sessions in a list, only the first card shows the full team brief; later ones fold it into "Ekip özeti" (team brief). "Bu ay" now counts from the first of the month in Istanbul time. The "Randevular" (appointments) page copy describes the admin-approved team sessions instead of student bookings.
- refactor(ui): polish pass (P3). A course page now highlights "Eğitimler" (trainings) in the menu and breadcrumb; the messages page and the course player show a loading placeholder shaped like the real page, and the mentors page placeholder matches the person cards. Mentor availability copy says "seans saati" (session time) instead of "slot". Small labels share one 11px size, the "Yeni kullanıcı" (new user), availability and export forms stack their fields on phones, and the login portal links and links inside Markdown show the keyboard focus ring. Retired addresses (`/admin/courses`, `/admin/exports`, `/mentors/<id>`) still redirect; the internal design preview page and an unused component were removed.
- refactor(ui): one visual language across the panels: page titles and card titles use the same size everywhere; every date, time, count and percentage uses the monospaced digits; session times read the same way on cards, the training page, mentor cards and e-mails ("8 Ara Sal 14:00 - 14:45"); course cards, the messages page and the export builder use the standard card surface; badges look the same on the dashboard and the profile, with a real progress bar for locked ones. The mentor and instructor directories are now the shared person cards: the sheet shows the profile, plus the slot picker ("Seans planla" (schedule a session)) for mentors or the courses taught ("Verdiği eğitimler") for instructors.
- fix(ui): no more sideways scrolling on phones or squeezed columns on desktop: "Kullanıcılar" (users) and the instructor's course roster are stacked rows on small screens; the instructor home's grading desk is a list where the whole row opens the grading sheet. The mentor and instructor directories now open details in the right-side sheet like every other person card.
- fix(ui): long words and links in descriptions, notes, tickets and team problems wrap instead of running past the card; on phones the header shows the full "HedeflerBir" name; report score bands read "0-49"; empty chart bars show a keyboard focus ring; the message list no longer has an invalid extra item for screen readers.
- fix: the admin home's weekly calendar ("Bu hafta" (this week)) is now a one-row-per-day agenda: times stay on one line ("11:00 - 11:45") and titles are no longer cut off, empty days shrink to a short "Plan yok" (nothing planned) line, and on phones the week no longer takes several screens.
- fix: PDF downloads (certificates and PDF report exports) work on the live site again: the deployed build was missing the PDF library's built-in font files, so every PDF render failed.
- feat: e-mails (password reset, invites, session notices) can be sent through your own mail server over SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`), for example a Hostinger mailbox, instead of Resend. Once set in hPanel, "Şifremi unuttum" (forgot password) sends reset links again. Mail goes out as HTML plus plain text; the password is never sent unencrypted and never logged.
- fix: cancelling a session an admin scheduled at a custom time ("Yeni seans" (new session)) no longer turns that time into open mentor availability; only times the mentor published reopen. Sessions scheduled before this release are not marked and still reopen.
- fix: mentoring badges and the exported session counts no longer depend on a participant's current team: each completed session is recorded for the members of the team at the time, so moving to another team keeps earned progress (and doesn't inherit the new team's sessions). Existing completed sessions were backfilled from today's team membership.
- fix(security): the KVKK consent is now enforced on the server: a direct POST to the login endpoint without it is refused ("Devam etmek için KVKK metnini onaylamalısın." (you must accept the KVKK notice)). Login, user creation and CSV import treat e-mail addresses case-insensitively, so a stored `Ali@X.com` can log in and can't get a duplicate account.
- fix(security): changing your password on the profile page signs out your other devices and keeps the current one signed in.
- fix: a team with pending or approved mentoring sessions can no longer be deleted, and a training with a roll call or assignment submissions can no longer be deleted ("Eğitimler" (trainings) shows why); both used to wipe history silently.
- fix: cancelling an approved mentoring session now notifies the whole team and the mentor. Before, only one person was told (and only the mentor when an admin cancelled). Approving a session whose mentor has since been suspended or given another role is refused, and pending sessions (not only approved ones) now block changing a mentor's role.
- fix: two admins scheduling the same mentor or team at the same time, or approving and cancelling at once, no longer produce double bookings or a server error.
- fix: awarding a badge twice (double click) no longer fails or sends a duplicate notification; creating two trainings at once no longer fails on the ordering index.
- fix: mentor sessions that were never approved no longer appear in the mentor's past sessions or in reports; team members can download the calendar file of their team's session.
- fix: one-off mentor availability is created in Istanbul time whatever the browser's time zone; the quiz timer and relative times ("3 saat önce" (3 hours ago)) no longer cause hydration warnings.
- fix: login, password reset and certificate verification pages now show the "Bir şeyler ters gitti" (something went wrong) screen on errors instead of a blank page; long e-mails, links and texts no longer overflow the person drawer.
- chore: removed dead links to mentor profile pages and the unused course and enrollment admin components left from the old "Programlar" (programmes) UI.
- fix: report exports ("Rapor indir" (download report)) failed on the live site after the `glob` upgrade: `/api/admin/exports` answered every request with a server error. archiver-utils (under exceljs) now loads `glob` only when it is actually used (never, for our exports), the build applies the patches itself, and each export format loads separately with errors logged.
- fix(security): `glob` forced to 14.x via `overrides` (CVE-2026-144291, moderate, reported by Hostinger's scanner for `glob@7.2.3` under `exceljs`). The vulnerable code path was never used; XLSX exports verified. `npm audit` reports 0 vulnerabilities.
- fix(auth): password reset e-mails no longer fail silently. Every request is audited ("Şifre sıfırlama bağlantısı istendi" (reset link requested)); a provider rejection (for example an unverified sender domain) is logged with a masked address and audited as "Sıfırlama e-postası gönderilemedi" (reset e-mail could not be sent). In production without `RESEND_API_KEY`, the "Şifremi unuttum" (forgot password) form now says that e-mail is unavailable and to contact an admin, instead of promising a link that never arrives.
- fix(auth): the reset lookup ignores letter case in stored addresses, and "Girişe dön" (back to login) on the forgot-password page returns instructors and mentors to `/expert-login`.
- feat(admin): "Şifre sıfırla" (reset password) on `/admin/users`, in the participant drawer on `/admin/participants` and in the instructor drawer on `/admin/trainings`. The admin types a temporary password or uses "Rastgele oluştur" (generate) and copies the result. The user's sessions are signed out, pending reset links stop working, and the first-login reminder asks them to change it. Audited as "Yönetici geçici şifre atadı" (admin set a temporary password).
- fix: generated temporary passwords always contain upper case, lower case and a digit, so they also pass the password rules.
- fix: opening a person's drawer on the admin participants page no longer triggers a React duplicate-key warning.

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
