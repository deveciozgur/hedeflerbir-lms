# Changelog

All notable changes to HedeflerBir LMS (app.hedeflerbir.com). Newest first. Entries before 6 Dec 2026 are summarized from the git history by week; see `git log` for every commit.

## 2027-01-01

- chore: a `staging` branch for the staging site (`staging.hedeflerbir.com`): CI runs on it too, and the README describes the release order (staging first, then `main`).
- fix(deps): `glob` 15.0.21 through `overrides` (GHSA-wrmj-w8jm-xw4g, GHSA-c239-qjhw-c3qg, both low, listed by hPanel's scanner). The app never loads glob at run time.
- chore(deps): Next.js 16.5 and React 19.3. `src/middleware.ts` is now `src/proxy.ts` (same RBAC redirects and per-request CSP nonce, on the Node.js runtime); production builds keep webpack (`next build --webpack`) with one worker for Hostinger's process limit; ESLint uses eslint-config-next's flat configs directly.
- chore(deps): Prisma 7.10. Queries go through the node-postgres driver adapter instead of the Rust engine (`src/server/db-connection.ts`; the existing `DATABASE_URL` parameters such as `connection_limit` keep their meaning, and remote databases are reached over TLS). `prisma.config.ts` replaces the datasource URLs in `schema.prisma` and the seed entry in `package.json`; `prisma migrate diff` now takes `--from-config-datasource`. Node.js 20.19 or newer is required. Nothing changes for users. `npm run db:check:prod` (read-only, `scripts/db-check.ts`) checks that the new driver reaches the production database.
- docs: the calendar 404, forwarded-host, upload sandbox header and certificate caching notes were added to this file and CLAUDE.md.

## 2026-12-31

- chore: the `/guncelle` command is now `/update-project` (`.claude/commands/update-project.md`) and its text is in English; the flow is unchanged.

## 2026-12-28

- fix(deps): security updates for advisories published by the maintainers that `npm audit` doesn't list yet:
  - `next` 15.5.31: eight advisories, among them denial of service in image optimization and streaming route handlers, a middleware authorization bypass and a credential leak through Server Action redirects.
  - `nodemailer` 11.4.1: address parsing, TLS and prototype-pollution advisories. Malformed addresses are now refused instead of repaired.
  - `postal-mime` 4.3.1, `minimatch` 11.0.28 (patch adapted to its new entry files), `glob` 15.0.17 and `deepmerge-ts` 9.0.0 through `overrides`.

## 2026-12-26

- chore(deps): `domutils` 4.1.2 through `overrides` (used by the e-mail renderer), closing six high-severity denial-of-service advisories, among them GHSA-42h4-gpjh-8xhf. The rendered e-mails are unchanged.

## 2026-12-15

- chore(deps): `nodemailer` 10.6.7 and `postal-mime` 4.2.1 (the latter through `overrides`, used by resend), closing the four advisories hPanel reported: GHSA-2rr7-3r8j-j22f, GHSA-7j7x-qp4q-rwj3, GHSA-q8wm-54mj-r36p and GHSA-jh3p-792r-98gm.

## 2026-12-13

- chore(deps): `unzipper` pinned to 0.12.5 through `overrides` (high-severity zip slip advisory GHSA-2756-j7rr-9464 in the version exceljs pulls in); `npm audit` is clean again.
- chore: `scripts/cron.js` (bundled into the standalone build) triggers the hourly scheduled jobs from an hPanel "Node.js" cron job, reading `CRON_SECRET` from the app's environment so the secret is never written into the cron command.

## 2026-12-12

- feat: "Katılımcılar" (participants) pages for participants, instructors and admins have a search box (name, school; admins also e-mail) and 48 people per page, so they stay fast with thousands of participants.
- perf: the admin trainings page, the admin home and the reports load only counts; the roll call and the new-team dialog fetch their lists when opened, and report figures are computed in the database.
- refactor: one tested rule table for mentoring session status changes, smaller mentoring action files, and enforced boundaries for domain code.
- perf: passwords are hashed with Node's built-in scrypt off the main thread, so a wave of logins before a live session no longer slows every page. Existing passwords keep working and move to the new format at the next login.
- docs: staging setup (second Supabase project and hPanel app, `db:*:staging` scripts) so production no longer has to serve as the public demo; dependency upgrade plan for Next.js 16, Prisma 7 and Auth.js; patched packages pinned exactly.

## 2026-12-11

- feat: hourly scheduled jobs (`POST /api/cron`, secured with `CRON_SECRET`): due-assignment reminders for every participant, mentor slot top-up, badge re-sync and cleanup of expired reset links. Needs a cron job in hPanel (see README).
- fix: until an admin-issued password is changed, the account can't save anything; any action leads to the password form.
- fix: pages use a per-request nonce Content-Security-Policy instead of allowing every inline script.
- fix: attendance rate, averages and grade percentages come from one rule everywhere; the profile's attendance rate and badges ignore the hidden self-paced course; submission rates and score averages count active participants only, like programme progress.
- feat: rate limits on messages and support tickets, file uploads, report exports and public certificate PDFs ("Kısa sürede çok fazla istek gönderildi" (too many requests in a short time)); every API error now returns the same JSON body; S3/R2 and Resend calls give up instead of hanging.
- feat: the audit log records every report export (dataset, format, row count) and every time an admin opens someone else's conversation from "Tüm platform" (all conversations).
- fix: changing your password no longer records a new KVKK consent you didn't give; if the notice changed since your last login, you are asked to log in again.
- fix: a team with past mentoring sessions can no longer be deleted (reports would lose which team a session was for); an e-mail address can no longer be registered twice in different letter case; deleting a user or course with roll calls, submissions, sessions or certificates is refused by the database.
- fix: approving a session and adding a meeting link save their notifications together with the change; rescheduling at the start time of a cancelled session no longer changes that session's recorded length.
- fix: CSV-import invitation e-mails go out a few at a time over a pooled SMTP connection and are retried twice. Any that still fail appear in the audit log as "Davet e-postası gönderilemedi" (invitation e-mail failed), and the admin who ran the import gets a notification with the count.
- docs: the README deployment steps use `npm run db:status:prod` / `db:deploy:prod` / `db:seed:prod` instead of production database URLs on the command line.
- fix: a roll call is no longer limited to 1,000 participants (up to 10,000). Editing a roll call sends only the changed rows ("Yoklama güncellendi (1 değişiklik)" (roll call updated, 1 change)), and the server writes them in bulk instead of one query per participant.
- perf: the badge sync after a roll call runs only for participants whose status changed, in batches of 500 with a fixed number of queries per batch, and can no longer send the same badge notification twice.
- ops: `GET /api/health` reports whether the app and the database answer, plus the running build id (503 when the database is down), for uptime monitors and deploy checks.
- ops: every unhandled server error is logged as one JSON line with the error code (`digest`) users see, so a reported error can be found in the hosting logs.
- ops: GitHub Actions CI runs migrations, the seed, typecheck, lint, tests, the build and a dependency audit on every push to `main` and on pull requests.
- security: the login and password-reset limits key on `X-Real-IP`, which Hostinger's proxy sets and a client can't forge, instead of the left-most `X-Forwarded-For` entry, which a client could prefix to slip past the per-IP limit.
- security: the login throttle counts an attempt before checking the password, so parallel requests can no longer get past the limit; the same applies to the current-password check on the profile page. One address is locked from one IP after 10 failures and from all IPs after 50, so a stranger can't lock someone out with 10 wrong passwords. The IP source can be pinned with `TRUSTED_PROXY_HOPS`.
- security: Row Level Security is enabled on the 20 tables the first migration created without it, so the Supabase REST API can't read them with the anon key.
- security: the seed refuses any non-local database without `SEED_ALLOW_PRODUCTION=true` and a custom `SEED_PASSWORD` (12+ characters), and no longer reactivates suspended demo accounts.
- security: changing an account's role or suspending/reactivating it signs that account out everywhere.
- fix: re-uploading an assignment can no longer overwrite a grade given in the meantime; a parallel double submit is refused and its file removed.
- fix: booking a session for a team on an open slot checks the mentor's other sessions too, not only the team's.
- security: a Content-Security-Policy header on every page (self only, plus R2 for images and files, YouTube nocookie and Vimeo frames; inline scripts stay allowed until nonces exist). Files served inline from local storage get `Content-Security-Policy: sandbox`, except PDFs.
- fix: the same-origin check compares hosts case-insensitively.
- fix: a certificate PDF that fails to render returns a Turkish error (500) instead of an unhandled exception; certificate PDFs are cached publicly for an hour.

## 2026-12-08

- fix: the calendar downloads (`/api/calendar/session/[sessionId]`, `/api/calendar/appointment/[appointmentId]`) answer 404 for a malformed id before querying the database.
- fix: the profile password change accepts a comma-separated `X-Forwarded-Host` (it compares the first entry), so a legitimate change behind the proxy is no longer refused with 403.
- feat(admin): "Raporlar" (reports) now shows only the live-training programme. The hidden self-paced demo course no longer appears in "Program bazında" (per programme), and the video metrics are replaced: "Program ilerlemesi" (programme progress, the participants' average of attended / all trainings, as on their home page) and "Bu hafta katılım" (attended this week) instead of "Eğitim tamamlama" (lesson-based completion) and "Bu hafta izlenme" (watch time), and a "Haftalık canlı eğitim katılımı" (weekly live-training attendance) chart instead of weekly watch hours. "Retention (14 gün)" is now "Aktif katılımcı (14 gün)" (active participants, 14 days) and counts submissions and attended trainings.
- feat(admin): two new export datasets, "Katılımcı demografisi" (participant demographics: school, department, city, team, whether team representative, account status) and "Eğitmen ve mentor uzmanlıkları" (instructor and mentor expertise: role, title, expertise areas, trainings given, sessions completed). "Mentorluk seansları" (mentoring sessions) is now team-based: team, representative, number of attendees of completed sessions and the outcome. "Katılımcı başarı raporu" (participant success report) shows team, trainings attended and badges instead of watched recordings and project progress. The unused "Proje ilerlemeleri" (project progress) dataset is removed. Exports leave out the hidden demo course.
- fix: badges now follow corrections. When a roll call is corrected from "Katıldı" (attended) to "Katılmadı" (absent), the training's badge is taken back; a badge an admin gave by hand stays (migration `20261208180000_user_badge_manual`, which marks the badges already given by hand from the audit log).
- change: participants no longer see a "Katıl" (join) button for mentoring sessions on their home page and "Mentorlar" (mentors); the meeting link comes in the approval notification, the "bağlantı eklendi" (link added) notification and the calendar file. Live-training join links are unchanged. Added the `product-ops` project agent.
- chore: local dev server moved from port 3003 to 3013 (3003 is now used by another local project); update `AUTH_URL` in your `.env` to `http://localhost:3013`.
- feat(admin): the admin home's "Aksiyon bekleyenler" (needs action) card now warns "Yüklenen dosyalar kalıcı değil" (uploaded files are not permanent) when the live site keeps uploads inside the app folder, which every deploy replaces: submitted assignment files and profile photos are lost at each deploy until S3/R2 or an absolute `UPLOADS_DIR` outside the app folder is set in hPanel. The warning used to be only in the server log.
- fix: "Toplam devam oranı" (overall attendance rate) on the participant home now counts only trainings whose roll call was taken, with excused absences left out, like the profile page. Upcoming trainings used to pull it down: attending all 3 held trainings of a 10-training programme showed "%30".
- fix: mentor and participant views can no longer cancel a session that is still waiting for approval (only an admin can withdraw it). Reports, the mentoring export and the per-mentor statistics on "Raporlar" (reports) now count only sessions that were approved, so pending sessions no longer show as upcoming or unmarked, and ones withdrawn before approval no longer count as cancelled. "Retention (14 gün)" now counts only current participants and can no longer pass 100%, and admin-created sessions no longer count as participant activity.
- fix: the mentor home's "Seans raporu" (session report) ring no longer causes a page error for people with reduced motion turned on, and session buttons and the availability form's date no longer differ between the server and the browser around a session start or midnight.
- chore: the report export's filter is labelled "Program" ("Tüm programlar" (all programmes)), since it lists programmes; removed code left over from the retired course admin screen and the old mentor detail page. Added the `qa-auditor` project agent.
- fix(security): someone who must change a temporary password (new account, CSV import or admin reset) now sees a window that can't be closed, "Önce şifreni değiştir" (change your password first), on every page except the profile, with "Şifremi Değiştir" (change my password, opens the password card) or "Çıkış yap" (sign out); it used to be a banner they could dismiss. A suspended person who is signed out by the system now lands on the login page with a notice saying the account was suspended, instead of a plain login form. Visiting `/logout` from a link or another site no longer signs anyone out; the "Çıkış yap" items in the user menu and the command palette sign out through a server action.
- feat(kvkk): every login now records which version of the KVKK notice the person agreed to and keeps the date of their first recorded consent, next to the latest one (migration `20261208170000_kvkk_consent_version`). The notice shows its date ("Metin tarihi: 2 Kasım 2026" (text dated 2 November 2026)). Accounts that signed in before this change get their first date at their next login.
- fix(security): signing in with an unregistered e-mail now takes as long as a wrong password, so response times no longer reveal which addresses have an account. Failed logins for unregistered addresses are kept in the audit log with a masked e-mail ("k***@ornek.com") instead of the full address, since those people never joined (KVKK data minimisation). The address a user returns to after signing in is now checked by its resolved origin, so a crafted link can't send someone to another site after login.
- chore(db): indexed notifications by user and date (migration `20261208160000_index_notifications_by_date`). The bell loads the newest notifications on every page; it no longer sorts all of a user's notifications to do it. No behaviour change.
- fix: "Destek Masası" (support desk) status changes are now recorded in the audit log ("Destek talebi durumu değişti" (support ticket status changed), e.g. "Açık → Çözüldü" (open → resolved)), and two admins resolving the same ticket at once no longer send the requester two "Destek talebin çözüldü" (your ticket was resolved) notifications; the second one sees "Talep az önce güncellendi" (the ticket was just updated). Replying no longer reopens a ticket that was resolved a moment earlier.
- fix(security): "Şifremi unuttum" (forgot password) now accepts at most 10 requests per connection in 15 minutes, on top of the existing hourly limit per account, so one person cycling through addresses can't flood inboxes or the mail server. After that the form answers "Çok fazla şifre sıfırlama isteği gönderildi" (too many reset requests); the audit log shows "şifre sıfırlama istekleri 15 dakika durduruldu" (reset requests paused for 15 minutes).
- fix: roll-call lists and the "kayıtlı katılımcı" (enrolled participants) count on "Eğitimler" (trainings) now show only current participants. A participant moved to another role (mentor, instructor, admin) no longer appears in the roll call, and suspended or former participants no longer count as enrolled for upcoming trainings. A training's "X/Y katıldı" (X of Y attended) now counts the people on that roll call, so past results stay as they were. Grading lists still show everyone who submitted.
- fix: notifications for a new training, a new assignment, a course announcement or a published recording now go only to active participants. Suspended accounts and people moved to another role (mentor, instructor, admin) kept their old enrollments and piled up notifications they couldn't read, which also inflated the "kişiye bildirim" (people notified) counts in the audit log.
- feat(admin): "Denetim Kayıtları" (audit log) now also records published announcements ("Duyuru yayınlandı": title, programme or platform-wide, high priority, how many people were notified) and new assignments ("Ödev oluşturuldu": title and how many students were notified). Both appear under the "Eğitim" (trainings) filter.
- chore(db): indexed the eight foreign keys that had no index (`AuditLog.actorId`, `UserBadge.badgeId`, `Announcement.authorId`, `SupportTicket.requesterId`, `AssignmentFeedback.reviewerId`, `QuizAttempt.userId`, `Certificate.courseId`, `LessonView.sessionId`; migration `20261208150000_index_foreign_keys`). Postgres doesn't index foreign keys on its own, so deleting a user, badge or course scanned these tables in full, and the audit log grows with every login. No behaviour change.
- chore(db): dropped the unused `Profile.meetingUrl` column (migration `20261208140000_drop_profile_meeting_url`). No screen showed it: meeting links live on each mentoring session (`Appointment.meetingLink`) and each training (`CourseSession.meetingUrl`, unchanged).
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
