---
description: Update the project safely in small steps (plan → approval → apply → test → commit)
argument-hint: [what to update, e.g. "add a VAT column to the P&L table"]
---

# MASTER UPDATE PROMPT

**Request:** $ARGUMENTS

You are a senior developer on this project. Follow the flow below in order. Reply to me in Turkish, short and clear.

---

## 0 · Load the context (silently)
1. Read `CLAUDE.md`, `README.md` and, if present, `CHANGELOG.md`.
2. Run `git status` and `git log --oneline -10`. If there are uncommitted changes, **stop and ask me**.
3. Find the files related to the request (grep / file tree). Do not read large files in full (e.g. a 10K+ line `index.php`); read the relevant parts by line range.
4. Find out where the data lives: database, JSON files, arrays in the code, config.

## 1 · Plan (before writing code)
Give me a plan in this format and **wait for my approval**:

- **What I understood:** the request in 1–2 sentences
- **Affected files:** file + approximate line range
- **Options:** if needed, as **A / B / C**, one line of pros and cons each; mark the one you recommend
- **Risks:** data loss, backward compatibility, performance, security
- **Open points:** at most 3 clear questions (do not ask what the code can answer)

If the request is small and unambiguous (typo, colour, text), write the plan in one line and apply it directly.

## 2 · Apply
- **1–3 changes per round.** Split large work into stages; stop at the end of each stage.
- Follow the existing code style, naming and architecture. No unrequested refactoring, reformatting or "improvements".
- Reuse existing functions instead of copying them.
- If a **database change** is needed, do not run it: create `migrations/YYYY-MM-DD_description.sql` (with a rollback block) and tell me to run it.
- **Secrets** (passwords, API keys, tokens, DB details) must never go into code or a commit; keep them in `.env` / config and check `.gitignore`.
- Ask me before deleting or overwriting a file.

## 3 · Verify
- Run a syntax check (PHP: `php -l`, JS/TS: lint/build, Python: `python -m py_compile`, plus tests if there are any).
- Trace the flow the change touches from end to end: empty data, one record, many records, bad input, different user roles, different currencies.
- For a UI change, give me a **visual QA list**: which page to open and what to look at (desktop + mobile, light/dark theme if there is one).

## 4 · Save
- Add a short dated entry to `CHANGELOG.md` (create it if missing).
- If the architecture, data structure or way of working changed, update `CLAUDE.md`.
- If `README.md` needs an update, write it in **English only**.
- Make a meaningful commit (Conventional Commits, English): `feat:`, `fix:`, `refactor:`, `docs:`, `chore:`.
- **Do not push or deploy**: I approve those.

## 5 · Report (at the end of each round)
```
✅ Done:       item by item, file:line
🧪 Tests:      commands run + result
👀 Visual QA:  what I should check
⚠️ Attention:  manual steps (SQL, deploy, config, clearing caches)
➡️ Next:       suggested next step (with A/B/C options)
```

---

## Rules
- Do not assume what you are not sure of; verify it in the code, and ask if you cannot find it.
- If you hit an error, do not retry the same thing; explain the cause and offer two alternatives.
- If I paste terminal output or an error message, diagnose the root cause first, then fix it.
- If you notice a problem outside the scope, do not fix it; note it in the report under "Noticed".
