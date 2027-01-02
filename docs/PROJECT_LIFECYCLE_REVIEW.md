# QMP Inspect: project lifecycle review

2 January 2027. Review of the whole project against the company's nine stages.

## Result

**The software is ready for user acceptance testing. It is not yet final for client delivery.** No critical software fault is known. Five things must be closed first, and only the company can close them (section 3).

## 1. The nine stages

| # | Stage | Status | What exists | What is still open |
|---|---|---|---|---|
| 1 | Business plan | **Draft** | `docs/BUSINESS_PLAN.md`, written in this review from the approved source documents | Prices, targets, budget, CEO approval |
| 2 | Project planning | **Done** | Requirements (R1 to R126), build roadmap, MVP plan, phase status | None |
| 3 | System architecture | **Done** | Architecture brief, runbook section 1, 299 database migrations, environment guide | Separate staging system |
| 4 | UI/UX design | **Done** | Prototype, design system, UI reviews, phone layout, step-by-step guide on every page | Arabic text checked by a native speaker |
| 5 | Development | **Done** | Web app (83 pages), PDF service, offline mode, six user roles | None critical |
| 6 | Code and quality review | **Done** | Full review on 1 January 2027, all confirmed practical faults fixed; risk register | One rule to decide: sign a Hold again after a failed inspection |
| 7 | Testing and QA | **In progress** | Automated tests, client isolation test, updated UAT guide with 92 tests | UAT result signed; load test |
| 8 | Deployment | **Done, live** | Live site, health check, security headers, rollback plan, `pnpm verify` | Uptime monitor |
| 9 | Maintenance and support | **Partly** | Runbook, incident plan, backup script, error alerts (when Sentry is set), release notes | Restore test, contact names, support email |

## 2. What was checked on 2 January 2027

| Check | Result |
|---|---|
| Live site: app, database, storage, PDF service | All "ok" |
| Private pages without login | All go to the sign-in page |
| Types, lint, migration names | Pass |
| Automated tests | 1,625 web tests and 265 PDF-service tests pass (4 PDF-service tests skipped) |
| Production build | Pass |
| Known security problems in packages | None critical |
| Database rebuilt from its migration files (local copy) | 104 tables; every one has access rules switched on |
| Reading or changing data without login (local copy) | Nothing possible |
| Outsider without access (local copy) | Sees only their own profile and three shared word lists |
| A client or contractor reading another client's rows (local copy) | No row visible in 62 tables and views |
| Button names in the UAT guide against the app | All match |

The access tests ran on a local copy, not on the live database. They prove the rules in the code. Six small tables could not be filled with test rows. One old migration file (`20260923030000`, speed improvements) does not run on an empty database, so a new staging system needs that file repaired first.

### Gaps found and fixed in this review

1. The public Privacy and Terms pages showed 20 unfinished "[OWNER TO FILL]" texts. They are gone, and a test stops them from coming back.
2. The Help page showed an unfinished support address. It now says whom to ask.
3. There was no business plan. A draft now exists.
4. There was no single release check. `pnpm verify` now runs all of them. This matters because the company does not use CI.
5. The UAT guide was older than the app. It now covers the Planner, Finish project and password reset by code, with new pictures.
6. What's new in the app stopped in October. The January release is added.
7. Usage & Cost counted only the first 1000 records. It now counts all.

## 3. Must be closed before client delivery

| # | Action | Who | Done when |
|---|---|---|---|
| 1 | Do the UAT guide and sign its result page | Tester and product owner | No open failure that stops work |
| 2 | Confirm Supabase backups are on, and restore one into a test project | Supabase owner | Date and result written in the runbook |
| 3 | Supply legal name, privacy contact, how long data is kept, liability and governing law; have a lawyer approve. They go in `apps/web/lib/legal/company.ts` | CEO and lawyer | The pages no longer say "Draft" |
| 4 | Set the support email (`NEXT_PUBLIC_SUPPORT_EMAIL`) and fill in the names in `docs/INCIDENT_RESPONSE.md` | Operations | A test message gets an answer |
| 5 | Run Supabase > Advisors > Security on the live database, switch on leaked-password protection, and change every demo password | Supabase owner | No red item left |

## 4. Should follow soon after

| Action | Why |
|---|---|
| Uptime monitor on `/api/health` | You hear about a stop before the client does |
| Staging system, then the load test in `load-tests/` | Speed with many users at once has never been measured |
| Two-step sign-in for every Admin | Admin accounts can see all clients |
| Decide the Hold rule after a failed inspection | Today the earlier signature still counts |
| Name a second person who can run a release | The project depends on one person |

## 5. Rule for every release from now on

1. Write what changes and why.
2. Build it, with a test for each rule.
3. Run `pnpm verify`. Push only when it says "All checks passed."
4. Apply new database files before the app needs them.
5. Check `/api/health` and the changed pages on the live site.
6. Add the change to `CHANGELOG.md` and What's new.

## 6. Final approval

| Role | Name | Decision | Date |
|---|---|---|---|
| CEO | | | |
| Product owner | | | |
| Test lead | | | |
