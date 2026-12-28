// Renders the printable HTML for the monthly client report pack (R109) — one organisation, one
// calendar month, aggregated across ALL of that organisation's projects: first-time pass rate,
// inspections completed, NCR summary, and ITP completion %. Mirrors itpTemplate.ts's structure and
// burgundy/gold branding so the two documents read as one family of JAGS-issued reports. Puppeteer
// renders this to A4 portrait PDF in generateMonthlyReportPack.ts; this module only builds the
// markup, so it can be eyeballed/tested without a browser.

import { cell, documentHtml, esc, section, sentenceCase, type DocumentBranding, type DocumentIdentity } from "./documentDesign";
export interface MonthlyReportProjectRow {
  projectId: string;
  projectNumber: string;
  projectName: string;
  inspectionsCompleted: number;
  ncrsOpened: number;
  ncrsClosed: number;
}

export interface MonthlyReportTemplateData {
  /** Organisation brand colours (co-branded / white-label only) — see orgBranding.ts. */
  branding?: DocumentBranding;
  organizationName: string;
  year: number;
  month: number; // 1-12
  monthLabel: string; // e.g. "September 2026"

  /** % of itp_items whose first inspection_record in the month passed on the first attempt. Null when there were no first attempts in the month. */
  firstTimePassRate: number | null;
  firstTimePassCounts: { firstAttempts: number; firstTimePasses: number };

  /** inspection_records with a non-null overall_result, created in the month, across all the org's projects. */
  inspectionsCompleted: number;

  /** NCRs raised and closed in the month, by severity. */
  ncrsOpenedInMonth: number;
  ncrsClosedInMonth: number;
  ncrsBySeverity: { severity: string; opened: number; closed: number }[];

  /** % of the org's ITPs (all-time, not month-scoped — an ITP's completion state is a snapshot, not
   *  something that happened "in" a month) with status = 'client_accepted'. */
  itpCompletionRate: number | null;
  itpCompletionCounts: { clientAccepted: number; total: number };

  perProject: MonthlyReportProjectRow[];

  generatedAt: Date;
}

function pct(value: number | null): string {
  return value === null ? "&mdash;" : `${value.toFixed(1)}%`;
}

function renderKpiCards(data: MonthlyReportTemplateData): string {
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
      label: "NCRs this month",
      value: `${data.ncrsOpenedInMonth} / ${data.ncrsClosedInMonth}`,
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
    return `<p class="muted">No NCRs raised or closed this month.</p>`;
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
      <thead><tr><th>Severity</th><th>Opened this month</th><th>Closed this month</th></tr></thead>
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

export function monthlyReportIdentity(data: MonthlyReportTemplateData): DocumentIdentity {
  return {
    documentType: "Monthly Quality Report",
    subject: data.organizationName,
    docNo: `MONTHLY-${data.year}-${String(data.month).padStart(2, "0")}`,
    dateLabel: "Period",
    date: data.monthLabel,
    status: "Issued",
    organizationName: data.organizationName,
    branding: data.branding,
    generatedAt: data.generatedAt,
  };
}

export function buildMonthlyReportHtml(data: MonthlyReportTemplateData): string {
  return documentHtml({
    title: `${data.organizationName} Monthly Quality Report ${data.monthLabel}`,
    branding: data.branding,
    body: `
  ${renderKpiCards(data)}
  ${section(`NCR summary, ${data.monthLabel}`, renderNcrTable(data.ncrsBySeverity.map((r) => ({ ...r, severity: sentenceCase(r.severity) }))))}
  ${section("Results by project", renderProjectTable(data.perProject))}
  <p class="small">Covers all services this organisation is licensed for.</p>`,
  });
}
