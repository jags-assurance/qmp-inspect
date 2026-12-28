// Renders the printable HTML for the weekly client report pack — the same KPI set as the monthly
// pack (monthlyReportTemplate.ts) but scoped to a 7-day window instead of a calendar month. Kept as
// its own template file (rather than parameterising buildMonthlyReportHtml) to match this
// codebase's existing convention of one template file per report job (see fatReportTemplate.ts /
// inspectionReportTemplate.ts / monthlyReportTemplate.ts, none of which share a base template
// either) — only the aggregation query logic (reportPackAggregation.ts) is actually shared, since
// that's the part that was genuinely generic over any date range.

import { cell, documentHtml, esc, section, sentenceCase, type DocumentBranding, type DocumentIdentity } from "./documentDesign";
import type { MonthlyReportProjectRow } from "./monthlyReportTemplate";

export interface WeeklyReportTemplateData {
  /** Organisation brand colours (co-branded / white-label only) — see orgBranding.ts. */
  branding?: DocumentBranding;
  organizationName: string;
  weekStartIso: string; // YYYY-MM-DD, inclusive
  weekEndIso: string; // YYYY-MM-DD, inclusive (weekStart + 6 days)
  weekLabel: string; // e.g. "15 Sep 2026 - 21 Sep 2026"

  /** % of itp_items whose first inspection_record in the week passed on the first attempt. Null when there were no first attempts in the week. */
  firstTimePassRate: number | null;
  firstTimePassCounts: { firstAttempts: number; firstTimePasses: number };

  /** inspection_records with a non-null overall_result, created in the week, across all the org's projects. */
  inspectionsCompleted: number;

  /** NCRs raised and closed in the week, by severity. */
  ncrsOpenedInWeek: number;
  ncrsClosedInWeek: number;
  ncrsBySeverity: { severity: string; opened: number; closed: number }[];

  /** % of the org's ITPs (all-time, not week-scoped — an ITP's completion state is a snapshot, not
   *  something that happened "in" a week) with status = 'client_accepted'. */
  itpCompletionRate: number | null;
  itpCompletionCounts: { clientAccepted: number; total: number };

  perProject: MonthlyReportProjectRow[];

  generatedAt: Date;
}

function pct(value: number | null): string {
  return value === null ? "&mdash;" : `${value.toFixed(1)}%`;
}

function renderKpiCards(data: WeeklyReportTemplateData): string {
  const cards = [
    {
      label: "First-time pass rate",
      value: pct(data.firstTimePassRate),
      sub: `${data.firstTimePassCounts.firstTimePasses} / ${data.firstTimePassCounts.firstAttempts} first attempts`,
    },
    {
      label: "Inspections completed",
      value: String(data.inspectionsCompleted),
      sub: `across ${data.perProject.length} project${data.perProject.length === 1 ? "" : "s"}`,
    },
    {
      label: "ITP completion",
      value: pct(data.itpCompletionRate),
      sub: `${data.itpCompletionCounts.clientAccepted} / ${data.itpCompletionCounts.total} client-accepted (all-time)`,
    },
    {
      label: "NCRs this week",
      value: `${data.ncrsOpenedInWeek} / ${data.ncrsClosedInWeek}`,
      sub: "opened / closed",
    },
  ];

  return `<div class="kpi-grid">${cards
    .map(
      (c) => `
      <div class="kpi">
        <div class="kpi-label">${esc(c.label)}</div>
        <div class="kpi-value">${c.value}</div>
        <div class="kpi-sub">${esc(c.sub)}</div>
      </div>`
    )
    .join("")}</div>`;
}

function renderNcrTable(rows: { severity: string; opened: number; closed: number }[]): string {
  if (rows.length === 0) {
    return `<p class="muted">No NCRs raised or closed this week.</p>`;
  }
  const body = rows
    .map(
      (r) => `
      <tr>
        <td>${cell(r.severity)}</td>
        <td>${cell(r.opened)}</td>
        <td>${cell(r.closed)}</td>
      </tr>`
    )
    .join("");
  return `
    <table class="grid">
      <thead><tr><th>Severity</th><th>Opened this week</th><th>Closed this week</th></tr></thead>
      <tbody>${body}</tbody>
    </table>`;
}

function renderProjectTable(rows: MonthlyReportProjectRow[]): string {
  if (rows.length === 0) {
    return `<p class="muted">This organisation has no projects yet.</p>`;
  }
  const body = rows
    .map(
      (r) => `
      <tr>
        <td>${cell(r.projectNumber)}</td>
        <td>${cell(r.projectName)}</td>
        <td>${cell(r.inspectionsCompleted)}</td>
        <td>${cell(r.ncrsOpened)}</td>
        <td>${cell(r.ncrsClosed)}</td>
      </tr>`
    )
    .join("");
  return `
    <table class="grid">
      <thead>
        <tr><th>Project no.</th><th>Project</th><th>Inspections completed</th><th>NCRs opened</th><th>NCRs closed</th></tr>
      </thead>
      <tbody>${body}</tbody>
    </table>`;
}

export function weeklyReportIdentity(data: WeeklyReportTemplateData): DocumentIdentity {
  return {
    documentType: "Weekly Quality Report",
    subject: data.organizationName,
    docNo: `WEEKLY-${data.weekStartIso}`,
    dateLabel: "Period",
    date: data.weekLabel,
    status: "Issued",
    organizationName: data.organizationName,
    branding: data.branding,
    generatedAt: data.generatedAt,
  };
}

export function buildWeeklyReportHtml(data: WeeklyReportTemplateData): string {
  return documentHtml({
    title: `${data.organizationName} Weekly Quality Report ${data.weekLabel}`,
    branding: data.branding,
    body: `
  ${renderKpiCards(data)}
  ${section(`NCR summary, ${data.weekLabel}`, renderNcrTable(data.ncrsBySeverity.map((r) => ({ ...r, severity: sentenceCase(r.severity) }))))}
  ${section("Results by project", renderProjectTable(data.perProject))}
  <p class="small">Covers all services this organisation is licensed for.</p>`,
  });
}
