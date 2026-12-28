import { docDate, docDateTime, documentHtml, kvTable, resultPanel, section, sentenceCase, signatureGrid, type DocumentIdentity, type SignatureCard } from "./documentDesign";
// The printable HTML for a single NCR (Non-Conformance Report): the finding and its close-out. The look comes from
// documentDesign.ts; this module only supplies the content.

export type NcrPdfSeverity = "observation" | "minor_ncr" | "major_ncr";
export type NcrPdfStatus = "open" | "in_progress" | "pending_verification" | "closed";

export interface NcrPdfData {
  ncrNumber: string;
  severity: NcrPdfSeverity;
  projectName: string;
  organizationName: string | null;
  status: NcrPdfStatus;

  // Finding
  description: string;
  requirementNotMet: string | null;
  /** Comma-joined photo captions/filenames, or null when there is no evidence to list. */
  evidence: string | null;
  assigneeName: string | null;
  dueDate: string | null;

  // Close-out
  rootCause: string | null;
  rootCauseCategory?: string | null;
  disposition?: string | null;
  correctiveAction: string | null;
  preventiveAction: string | null;
  verificationNotes: string | null;
  closedByName: string | null;
  closedAt: string | null;

  generatedAt: Date;
  /** The NCR's own date (raised date) — the document-control issue date. */
  issueDate?: string | null;
  approvals?: SignatureCard[];
  /**
   * Drives the letterhead/footer per the organisation's engagement_mode (Reqs R113-R118) — see
   * orgBranding.ts. Optional/undefined renders exactly as jags_led (today's unchanged branding).
   */
  branding?: NcrPdfBranding;
}

export interface NcrPdfBranding {
  engagementMode: "jags_led" | "co_branded" | "white_label";
  logoUrl: string | null;
  brandPrimaryColor?: string | null;
  brandAccentColor?: string | null;
}

const SEVERITY_LABEL: Record<NcrPdfSeverity, string> = { observation: "Observation", minor_ncr: "Minor NCR", major_ncr: "Major NCR" };

export function ncrIdentity(data: NcrPdfData): DocumentIdentity {
  return {
    documentType: data.severity === "observation" ? "Observation Report" : "Non-Conformance Report",
    subject: [data.organizationName, data.projectName].filter(Boolean).join(" · "),
    docNo: data.ncrNumber,
    revision: "0",
    dateLabel: "Raised",
    date: docDate(data.issueDate || data.generatedAt),
    status: sentenceCase(data.status),
    organizationName: data.organizationName,
    branding: data.branding,
    generatedAt: data.generatedAt,
  };
}

export function buildNcrPdfHtml(data: NcrPdfData): string {
  const severity = SEVERITY_LABEL[data.severity];
  const closed = data.status === "closed";
  const holdReleased = data.closedByName && data.closedAt ? `${data.closedByName}, ${docDateTime(data.closedAt)}` : "Pending";
  return documentHtml({
    title: `${data.ncrNumber} ${severity}`,
    branding: data.branding,
    body: `
  ${resultPanel(
    closed ? "ok" : data.severity === "major_ncr" ? "bad" : "warn",
    `${severity.toUpperCase()}: ${sentenceCase(data.status).toUpperCase()}`,
    closed ? "The finding below has been closed out and verified." : "The finding below has not been closed out yet."
  )}
  ${section(
    "Finding",
    kvTable([
      ["Finding", data.description],
      ["Requirement not met", data.requirementNotMet],
      ["Evidence", data.evidence],
      ["Assigned to", data.assigneeName],
      ["Due date", data.dueDate ? docDate(data.dueDate) : null],
    ])
  )}
  ${section(
    "Close-out",
    kvTable([
      ["Root cause category", data.rootCauseCategory ? sentenceCase(data.rootCauseCategory) : null],
      ["Root cause", data.rootCause],
      ["Disposition", data.disposition ? sentenceCase(data.disposition) : null],
      ["Corrective action", data.correctiveAction],
      ["Preventive action", data.preventiveAction],
      ["Verification", data.verificationNotes],
      ["Hold released", holdReleased],
    ])
  )}
  ${section("Approvals and signatures", signatureGrid(data.approvals ?? []), "sig-section")}`,
  });
}
