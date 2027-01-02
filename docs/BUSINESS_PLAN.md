# QMP Inspect: business plan

Version 1.0 draft, 2 January 2027. Taken from the approved source documents in `project_requiremnets_details/`. Lines marked **To decide** need the owner; no price, market size or date has been guessed.

## 1. The problem

Inspection teams plan with spreadsheets, sign on paper, send photos by email and build the final quality file by hand. Records get lost, a required signature is found missing late, and the client cannot see progress.

## 2. The product

One web application for the whole inspection job: plan (ITP), assign, inspect on site, sign, fix problems (NCR), release (IRN) and hand over a complete Data Book. It also covers single jobs, such as a factory test, where the report is the deliverable. It is the first of ten planned QMP modules.

## 3. Who uses it

| User | What they get |
|---|---|
| JAGS Admin and Field Engineer | One place to plan, inspect, review and hand over |
| Client | Live view of quality, acceptance of plans, signed handover |
| Main contractor and subcontractor | Clear requests, own sign-offs, corrective actions |
| TPI or laboratory | Invitations, notices and sign-off for their points |

## 4. How it earns

| Model | Who does the work | Income |
|---|---|---|
| JAGS-managed | JAGS does everything | Day rates |
| Client self-managed | The client's team, with JAGS support | Licence or subscription |
| Hybrid | Shared, as agreed | Both |

**To decide:** prices for each plan, contract length, what support is included.

## 5. What success means

| Goal | How to measure it |
|---|---|
| Faster handover | Days from last inspection to issued Data Book |
| Better first-time quality | First-time pass rate (KPIs) |
| No missed Hold or Witness | Overdue Hold points, notices sent |
| Problems closed in time | NCR age and overdue count |
| Clients use it | Active client users, plans accepted in the app |

**To decide:** the target number for each goal in the first 6 and 12 months.

## 6. Cost to run

Supabase (database, files, sign-in), Vercel (website), Railway (PDF service), Resend (email), and optionally Gemini (AI) and Sentry (error alerts). Usage & Cost in Settings shows activity. **To decide:** monthly budget and who approves it.

## 7. Main risks

| Risk | What is in place | Still open |
|---|---|---|
| One client sees another's data | Access rules on every database table, tested | Repeat the test before each large release |
| Service or data loss | Health check, rollback plan, backup script | Prove one restore |
| People do not change from paper | Simple Home, guide on every page, offline mode | Train the first teams |
| AI gives a wrong answer | AI only drafts; a person approves | None |
| One developer knows the system | Runbook, tests, this document set | Name a second person |

## 8. Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| CEO | | | |
| Product owner | | | |
