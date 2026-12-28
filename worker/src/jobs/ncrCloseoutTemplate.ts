import { docDate, documentHtml, kvTable, resultPanel, section, sentenceCase, signatureGrid, type DocumentIdentity, type SignatureCard } from "./documentDesign";
// The printable HTML for the certificate confirming that an NCR has been closed out. The look comes from
// documentDesign.ts; this module only supplies the content.

export type NcrCloseoutSeverity = "observation" | "minor_ncr" | "major_ncr";

export interface NcrCloseoutPdfData {
  ncrNumber: string;
  severity: NcrCloseoutSeverity;
  projectName: string;
  organizationName: string | null;

  description: string;

  rootCause: string;
  rootCauseCategory?: string | null;
  disposition?: string | null;
  correctiveAction: string;
  preventiveAction: string | null;
  verificationNotes: string;
  responsiblePartyName: string | null;

  closedByName: string | null;
  closedAt: string;
  assigneeName?: string | null;
  dueDate?: string | null;
  raisedAt?: string | null;
  /** e.g. "2 photos; documents: DOC-001, DOC-002". */
  evidenceSummary?: string | null;

  generatedAt: Date;
  /** Vault revision this render will be filed as, so the printed REV matches the vault. */
  revision?: string | null;
  approvals?: SignatureCard[];
  /**
   * Drives the letterhead/footer per the organisation's engagement_mode (Reqs R113-R118) — see
   * orgBranding.ts. Optional/undefined renders exactly as jags_led (today's unchanged branding).
   */
  branding?: NcrCloseoutPdfBranding;
}

export interface NcrCloseoutPdfBranding {
  engagementMode: "jags_led" | "co_branded" | "white_label";
  logoUrl: string | null;
  brandPrimaryColor?: string | null;
  brandAccentColor?: string | null;
}

const SEVERITY_LABEL: Record<NcrCloseoutSeverity, string> = { observation: "Observation", minor_ncr: "Minor NCR", major_ncr: "Major NCR" };

export function ncrCloseoutIdentity(data: NcrCloseoutPdfData, contentHash?: string): DocumentIdentity {
  return {
    documentType: "NCR Close-out Certificate",
    subject: [data.organizationName, data.projectName].filter(Boolean).join(" · "),
    docNo: data.ncrNumber,
    revision: data.revision ?? "0",
    dateLabel: "Closed",
    date: docDate(data.closedAt),
    status: "Closed",
    organizationName: data.organizationName,
    branding: data.branding,
    contentHash,
    generatedAt: data.generatedAt,
  };
}

export function buildNcrCloseoutPdfHtml(data: NcrCloseoutPdfData): string {
  const severity = SEVERITY_LABEL[data.severity];
  return documentHtml({
    title: `${data.ncrNumber} Close-out Certificate`,
    branding: data.branding,
    body: `
  ${resultPanel("ok", `${severity.toUpperCase()}: CLOSED`, "This certifies that the non-conformance below has been closed out, with its root cause, corrective action and verification recorded.")}
  ${section(
    "Finding",
    kvTable([
      ["Finding", data.description],
      ["Severity", severity],
      ["Responsible party", data.responsiblePartyName],
      ["Assigned to", data.assigneeName ?? null],
      ["Raised", data.raisedAt ? docDate(data.raisedAt) : null],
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
      ["Evidence", data.evidenceSummary ?? null],
      ["Verified and closed by", data.closedByName ? `${data.closedByName}, ${docDate(data.closedAt)}` : null],
    ])
  )}
  ${section("Approvals and signatures", signatureGrid(data.approvals ?? []), "sig-section")}`,
  });
}
