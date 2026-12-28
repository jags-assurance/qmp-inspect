// Renders the printable HTML for the one-click "Export portfolio summary (PDF)" report — a single
// JAGS-internal document covering EVERY project across EVERY organisation (unlike
// monthlyReportTemplate.ts, which is scoped to one organisation and one calendar month). Mirrors
// that file's structure and burgundy/gold branding so the two documents read as one family of
// JAGS-issued reports, and mirrors the metrics/logic shown in-app on
// apps/web/app/inspect/organisation/insights/page.tsx (Portfolio Insights) so the PDF and the live
// page never disagree about what a number means. Puppeteer renders this to A4 portrait PDF in
// renderPortfolioSummaryPdf.ts; this module only builds the markup, so it can be eyeballed/tested
// without a browser.

import { cell, docDate, documentHtml, esc, section, type DocumentIdentity } from "./documentDesign";
export interface PortfolioSummaryProjectRow {
  projectId: string;
  projectNumber: string;
  projectName: string;
  organizationName: string;
  /** The organisation's own primary brand colour (co-branded / white-label only; null = JAGS palette). Shown as a swatch beside its name, since one portfolio spans several organisations. */
  organizationBrandColor?: string | null;
  itpCompletionRate: number | null;
  openNcrs: number;
}

export interface PortfolioSummaryTemplateData {
  projectCount: number;
  organizationCount: number;

  /** Average of each project's (client-accepted / total) ITP completion %, same averaging as Portfolio Insights. */
  avgItpCompletionRate: number | null;

  /** Count of NCRs across the whole portfolio with status not 'closed'. */
  openNcrCount: number;

  /** % of itp_items whose first inspection_record (all-time) passed on the first attempt, portfolio-wide. */
  firstTimePassRate: number | null;
  firstTimePassCounts: { firstAttempts: number; firstTimePasses: number };

  perProject: PortfolioSummaryProjectRow[];

  generatedAt: Date;
}

const BRAND_HEX = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/;
function orgSwatch(color: string | null | undefined): string {
  if (!color || !BRAND_HEX.test(color)) return "";
  return `<span style="display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;background:${color};vertical-align:baseline"></span>`;
}

function pct(value: number | null): string {
  return value === null ? "&mdash;" : `${value.toFixed(1)}%`;
}

function renderKpiCards(data: PortfolioSummaryTemplateData): string {
  const cards = [
    {
      label: "Projects",
      value: String(data.projectCount),
      sub: `across ${data.organizationCount} organisation${data.organizationCount === 1 ? "" : "s"}`,
    },
    {
      label: "Avg ITP completion",
      value: pct(data.avgItpCompletionRate),
      sub: "client-accepted / total, averaged per project",
    },
    {
      label: "Open NCRs",
      value: String(data.openNcrCount),
      sub: "portfolio-wide, not yet closed",
    },
    {
      label: "First-time pass rate",
      value: pct(data.firstTimePassRate),
      sub: `${data.firstTimePassCounts.firstTimePasses} / ${data.firstTimePassCounts.firstAttempts} first attempts`,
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

function renderProjectTable(rows: PortfolioSummaryProjectRow[]): string {
  if (rows.length === 0) {
    return `<p class="muted">No projects in the portfolio yet.</p>`;
  }
  const body = rows
    .map(
      (r) => `
      <tr>
        <td>${cell(r.projectNumber)}</td>
        <td>${cell(r.projectName)}</td>
        <td>${orgSwatch(r.organizationBrandColor)}${cell(r.organizationName)}</td>
        <td>${pct(r.itpCompletionRate)}</td>
        <td>${cell(r.openNcrs)}</td>
      </tr>`
    )
    .join("");
  return `
    <table class="grid">
      <thead>
        <tr><th>Project no.</th><th>Project</th><th>Organisation</th><th>ITP completion</th><th>Open NCRs</th></tr>
      </thead>
      <tbody>${body}</tbody>
    </table>`;
}

export function portfolioSummaryIdentity(data: PortfolioSummaryTemplateData): DocumentIdentity {
  return {
    documentType: "Portfolio Summary",
    subject: "All clients and projects",
    docNo: `PORTFOLIO-${data.generatedAt.toISOString().slice(0, 10)}`,
    date: docDate(data.generatedAt),
    status: "Internal",
    generatedAt: data.generatedAt,
    footerNote: "Internal document; not for client distribution",
  };
}

export function buildPortfolioSummaryHtml(data: PortfolioSummaryTemplateData): string {
  return documentHtml({
    title: "Portfolio Summary",
    body: `
  ${renderKpiCards(data)}
  ${section("Results by project", renderProjectTable(data.perProject))}`,
  });
}
