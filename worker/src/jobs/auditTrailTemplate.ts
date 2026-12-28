// Printable HTML for a project's audit-trail export: a landscape A4 table of audit_log events.
// Puppeteer renders this in renderAuditTrailPdf.ts; this module only builds the markup. Same
// letterhead conventions as ncrCloseoutTemplate.ts / irnTemplate.ts, minus the document-control
// block (an export is a record of the trail, not a controlled, revisioned document).


import { docDate, documentHtml, esc as escapeHtml, sentenceCase as humanize, type DocumentIdentity } from "./documentDesign";
export interface AuditTrailPdfRow {
  createdAt: string;
  actorName: string | null;
  actorEmail: string | null;
  entityType: string;
  action: string;
  summary: string;
}

export interface AuditTrailPdfData {
  projectName: string;
  organizationName: string | null;
  /** Human description of the filters that were applied. */
  filterDescription: string;
  rows: AuditTrailPdfRow[];
  /** True when more events matched than are listed (the PDF row cap was hit). */
  truncated: boolean;
  rowCap: number;
  exportedByName: string | null;
  generatedAt: Date;
  branding?: {
    engagementMode: "jags_led" | "co_branded" | "white_label";
    logoUrl: string | null;
    brandPrimaryColor?: string | null;
    brandAccentColor?: string | null;
  };
}

export { esc as escapeHtml } from "./documentDesign";

export { sentenceCase as humanize } from "./documentDesign";

/** `YYYY-MM-DD HH:mm:ss` in UTC; the raw text when it does not parse. */
export function formatUtc(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toISOString().replace("T", " ").slice(0, 19);
}

export function renderAuditRowHtml(r: AuditTrailPdfRow): string {
  const actor = r.actorName ? `${escapeHtml(r.actorName)}${r.actorEmail ? `<div class="muted">${escapeHtml(r.actorEmail)}</div>` : ""}` : '<span class="muted">System</span>';
  return `<tr><td class="nowrap">${escapeHtml(formatUtc(r.createdAt))}</td><td>${actor}</td><td>${escapeHtml(humanize(r.entityType))}</td><td>${escapeHtml(humanize(r.action))}</td><td>${escapeHtml(r.summary)}</td></tr>`;
}

export function auditTrailIdentity(data: AuditTrailPdfData): DocumentIdentity {
  return {
    documentType: "Audit Trail",
    subject: [data.organizationName, data.projectName].filter(Boolean).join(" · "),
    docNo: `AUDIT-${data.generatedAt.toISOString().slice(0, 10)}`,
    dateLabel: "Exported",
    date: docDate(data.generatedAt),
    status: data.truncated ? "Incomplete listing" : "Complete listing",
    organizationName: data.organizationName,
    branding: data.branding,
    generatedAt: data.generatedAt,
    landscape: true,
  };
}

export function buildAuditTrailPdfHtml(data: AuditTrailPdfData): string {
  const body = data.rows.length ? data.rows.map(renderAuditRowHtml).join("") : '<tr><td colspan="5" class="muted">No audit events match these filters.</td></tr>';
  return documentHtml({
    title: `Audit trail: ${data.projectName}`,
    branding: data.branding,
    landscape: true,
    body: `
  ${data.truncated ? `<div class="alert">Incomplete listing. More events matched than fit in this PDF; only the most recent ${data.rowCap} are shown. Use the CSV export for the full trail.</div>` : ""}
  <p>Filters: ${escapeHtml(data.filterDescription)} &middot; ${data.rows.length} event${data.rows.length === 1 ? "" : "s"} listed, newest first, times in UTC${data.exportedByName ? ` &middot; Exported by ${escapeHtml(data.exportedByName)}` : ""}</p>
  <table class="grid">
    <thead><tr><th style="width:14%">Time (UTC)</th><th style="width:19%">Person</th><th style="width:12%">Record</th><th style="width:12%">Action</th><th>Summary</th></tr></thead>
    <tbody>${body}</tbody>
  </table>`,
  });
}
