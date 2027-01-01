# Dependencies: overrides, patches and advisories

Read this before bumping packages, changing `overrides` in `package.json`, or touching `patches/`.

## postinstall and patch-package

`postinstall` runs `prisma generate && patch-package`. npm 11's `allow-scripts` may skip `postinstall`: after `npm install`, run `npx prisma generate && npx patch-package` if lint or types fail. `npm run build` runs `patch-package` first because Hostinger (like npm 11's `allow-scripts`) may skip `postinstall`.

### `patches/minimatch+11.0.28.patch`

Gives minimatch 11 (forced by `overrides`) the v3-style export ESLint's toolchain expects; keep it when bumping either. The patch replaces the file's last `//# sourceMappingURL` line instead of appending after it, so patch-package recognises it as applied and never adds it twice (a second `export default` breaks ESLint). It also points the package's `exports` back at the readable `index.js`: from 11.0.2x on, minimatch loads `index.min.js` (and an ESM `module-sync` entry), which the patch doesn't touch.

### `patches/archiver-utils+2.1.0.patch` and `patches/zip-stream++archiver-utils+3.0.4.patch`

Make archiver-utils load glob only inside `expand()`, which exceljs never calls: with the glob override alone, the live `/api/admin/exports` returned 500 for every request (the whole route failed to load on Hostinger) although it worked locally. rimraf 2 already treats glob as optional.

The export route loads its writers (`csv`/`xlsx`/`pdf`) lazily after the auth check and logs `[exports] … failed` with the error, so one broken format can't take down the others. After touching exceljs, archiver or the overrides, probe `/api/admin/exports` live without a session (expect 401, not 500) and download an XLSX.

## `overrides`

- `effect`: patched 3.x (pulled in via Prisma / `@hookform/resolvers`).
- `mysql2`: 3.27.x (GHSA-f763-mv98-7rv9; the Prisma 7 CLI bundles it for its local tooling, the app never connects to MySQL).
- `glob`: 15.0.21 or newer (CVE-2026-144291 and later ones, last GHSA-wrmj-w8jm-xw4g and GHSA-c239-qjhw-c3qg; exceljs 4.4 → archiver/rimraf still ask for glob 7; see the archiver-utils patches above).
- `unzipper`: 0.12.5 (GHSA-2756-j7rr-9464, zip slip; exceljs 4.4 asks for 0.10 and only uses it to read workbooks, which the app never does).
- `deepmerge-ts`: 9.x (only `@prisma/config`, a build-time tool, uses it).
- `postal-mime`: 4.3.x (GHSA-q8wm-54mj-r36p, GHSA-jh3p-792r-98gm, GHSA-mj7g-3mmm-m3wc; resend pins 2.7.6 exactly and only uses it to parse received e-mail, which the app never does).
- `domutils`: 4.1.2 (GHSA-42h4-gpjh-8xhf and five more; `@react-email/render` → html-to-text 9 → htmlparser2 8 asks for 3.x and only re-exports it, to turn our own templates into plain text). 4.x is ESM-only, which works because Next.js bundles the e-mail code, so keep these packages out of `serverExternalPackages`.
- `nodemailer`: `$nodemailer`, pinning nodemailer 11 for Auth.js's unused optional peer.
- `minimatch`: 11.0.28 (see the patch above).

## Advisories

`npm audit` is clean. hPanel's "Güvenlik Açıkları" (vulnerabilities) page can list advisories `npm audit` doesn't know yet (check the package's own page, `https://api.github.com/repos/<owner>/<repo>/security-advisories`). Its automatic pull requests may change `package.json` without the lockfile, which breaks `npm ci`, so apply the bump locally instead of merging them.
