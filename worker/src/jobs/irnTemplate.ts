import { JAGS_ORGANISATION, drawnSignatureCard } from "./signatureCards";
import { verifyBlockHtml } from "./verification";
import {
  docDate,
  documentHtml,
  esc,
  formatLocation,
  kvTable,
  resultPanel,
  section,
  signatureGrid,
  type DocumentIdentity,
  type SignatureCard,
} from "./documentDesign";
// The printable HTML for an IRN (Inspection Release Note): confirms that an activity has passed inspection and
// its hold has been released. The look comes from documentDesign.ts; this module only supplies the content.

export interface IrnPdfData {
  irnNumber: string;
  projectName: string;
  organizationName: string | null;

  // The activity this IRN releases, and the inspection record it's based on.
  activity: string;
  itpNumber: string | null;
  inspectionRecordNumber: string;
  inspectionDate: string;
  location: string | null;
  overallResult: "pass" | "fail" | "partial" | null;
  inspectorName: string | null;
  /** Inspector's captured signature (data: URL PNG) and when it was applied. */
  inspectorSignatureDataUri?: string | null;
  inspectorSignedAt?: string | null;
  witnessName?: string | null;
  witnessSignatureDataUri?: string | null;
  /** Vault revision this render will be filed as, so the printed REV matches the vault. */
  revision?: string | null;
  /** QR code (data URI) + target URL of the public verification page; omitted when unavailable. */
  verifyQrDataUri?: string | null;
  verifyUrl?: string | null;

  // Release
  releaseDate: string;
  issuedByName: string | null;

  /** Set when the IRN has been voided (row kept, flagged). */
  voidedAt?: string | null;
  voidReason?: string | null;
  approvals?: SignatureCard[];
  generatedAt: Date;
  /**
   * Drives the letterhead/footer per the organisation's engagement_mode (Reqs R113-R118) — see
   * orgBranding.ts. Optional/undefined renders exactly as jags_led (today's unchanged branding).
   */
  branding?: IrnPdfBranding;
}

export interface IrnPdfBranding {
  engagementMode: "jags_led" | "co_branded" | "white_label";
  logoUrl: string | null;
  brandPrimaryColor?: string | null;
  brandAccentColor?: string | null;
}

function releaseStatus(data: IrnPdfData): string {
  return data.voidedAt ? "Void" : data.overallResult === "partial" ? "Conditional release" : "Released";
}

export function irnIdentity(data: IrnPdfData, contentHash?: string): DocumentIdentity {
  return {
    documentType: "Inspection Release Note",
    subject: [data.organizationName, data.projectName].filter(Boolean).join(" · "),
    docNo: data.irnNumber,
    revision: data.revision ?? "0",
    dateLabel: "Released",
    date: docDate(data.releaseDate),
    status: releaseStatus(data),
    organizationName: data.organizationName,
    branding: data.branding,
    contentHash,
    generatedAt: data.generatedAt,
  };
}

function renderOutcome(data: IrnPdfData): string {
  // Never default a missing result to PASS.
  const result = data.overallResult ? data.overallResult.toUpperCase() : "RESULT NOT RECORDED";
  if (data.voidedAt) {
    return resultPanel("bad", "VOID: NO LONGER VALID", `Voided on ${docDate(data.voidedAt)}. Reason: ${data.voidReason || "not recorded"}. Do not proceed on the strength of this document.`);
  }
  if (data.overallResult === "partial") {
    return resultPanel("warn", "CONDITIONAL RELEASE: PARTIAL", "The activity below has been inspected with a partial result. The hold is released conditionally, subject to the outstanding items being closed out.");
  }
  if (data.overallResult === "pass") {
    return resultPanel("ok", "HOLD RELEASED: PASS", "The activity below has been inspected and passed, and its hold is released for the next stage of work.");
  }
  return resultPanel("warn", `HOLD RELEASED: ${result}`, "The hold on the activity below has been released. See the inspection record for the result.");
}

export function buildIrnPdfHtml(data: IrnPdfData): string {
  const signedDate = data.inspectorSignedAt ?? null;
  const cards: SignatureCard[] = [
    drawnSignatureCard("JAGS field engineer", JAGS_ORGANISATION, data.inspectorName, data.inspectorSignatureDataUri ?? null, signedDate ?? data.inspectionDate),
    ...(data.witnessName || data.witnessSignatureDataUri ? [drawnSignatureCard("Witness", null, data.witnessName ?? null, data.witnessSignatureDataUri ?? null, signedDate)] : []),
    ...(data.approvals ?? []),
  ];
  return documentHtml({
    title: `${data.irnNumber} Inspection Release Note`,
    branding: data.branding,
    watermark: data.voidedAt ? "VOID" : null,
    body: `
  ${renderOutcome(data)}
  ${section(
    "Activity and inspection",
    kvTable([
      ["Activity", data.activity],
      ["Inspection and test plan", data.itpNumber],
      ["Inspection record", data.inspectionRecordNumber],
      ["Inspection date", docDate(data.inspectionDate)],
      ["Location", formatLocation(data.location)],
      ["Result", data.overallResult ? data.overallResult.toUpperCase() : "Not recorded"],
    ])
  )}
  ${section(
    "Release",
    kvTable([
      ["Hold status", releaseStatus(data)],
      ["Released by", data.issuedByName],
      ["Release date", docDate(data.releaseDate)],
    ])
  )}
  ${section("Approvals and signatures", signatureGrid(cards), "sig-section")}
  ${verifyBlockHtml(data.verifyQrDataUri ?? null, data.verifyUrl ?? null, esc)}`,
  });
}
