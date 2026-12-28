import { verifyBlockHtml } from "./verification";
import { cell, docDate, docDateTime, documentHtml, esc, gridTable, kvTable, resultPanel, section, signatureGrid, type DocumentIdentity } from "./documentDesign";
// The printable HTML for the Handover Certificate: the record that a Data Book was issued for handover, who issued
// it, the SHA-256 of the certified package, whether the handover was conditional and (when it exists) the client's
// acknowledgement. The look comes from documentDesign.ts; this module only supplies the content.

export interface HandoverCertificatePdfData {
  certificateNumber: string;
  issuedDate: string;
  issuedByName: string | null;
  bookNumber: string;
  bookTitle: string;
  bookRevision: string | null;
  projectName: string;
  organizationName: string | null;
  packageSha256: string | null;
  isConditional: boolean;
  conditionalReason: string | null;
  conditionalOpenItems: { description: string; location?: string | null; responsible_party_name?: string | null; due_date?: string | null }[];
  acknowledgedAt: string | null;
  receivedByName: string | null;
  receivedByCompany: string | null;
  acknowledgedOnBehalf: boolean;
  /** Signature drawn on the acknowledgement pad (PNG/JPEG data URL; S7-18). Anything else is ignored. */
  acknowledgementSignatureDataUri?: string | null;
  /** File name of the supporting evidence attached to the acknowledgement, if any. */
  acknowledgementEvidenceName?: string | null;
  /** Vault revision this render is filed as, so the printed REV matches the vault. */
  revision: string | null;
  /** QR code (data URI) + target URL of the public verification page; omitted when unavailable. */
  verifyQrDataUri?: string | null;
  verifyUrl?: string | null;
  generatedAt: Date;
  branding?: { engagementMode: "jags_led" | "co_branded" | "white_label"; logoUrl: string | null; brandPrimaryColor?: string | null; brandAccentColor?: string | null };
}

/** Only a bounded base64 PNG/JPEG data URL is ever embedded as an image (same rule the database enforces). */
export function safeSignatureDataUri(value: string | null | undefined): string | null {
  if (!value) return null;
  return /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(value) && value.length <= 700_000 ? value : null;
}

export function handoverCertificateIdentity(d: HandoverCertificatePdfData, contentHash?: string): DocumentIdentity {
  return {
    documentType: "Handover Certificate",
    subject: [d.organizationName, d.projectName].filter(Boolean).join(" · "),
    docNo: d.certificateNumber,
    revision: d.revision ?? "0",
    date: docDate(d.issuedDate),
    status: d.isConditional ? "Conditional" : "Issued",
    organizationName: d.organizationName,
    branding: d.branding,
    contentHash,
    generatedAt: d.generatedAt,
  };
}

export function buildHandoverCertificateHtml(d: HandoverCertificatePdfData): string {
  const outcome = d.isConditional
    ? resultPanel("warn", "CONDITIONAL HANDOVER", "The data book below is handed over subject to the conditions listed on this certificate.")
    : resultPanel("ok", "HANDOVER ISSUED", "This certifies that the data book below has been issued for handover to the client.");

  const conditions = d.isConditional
    ? section(
        "Conditions of this handover",
        `<p class="note">${cell(d.conditionalReason)}</p>${
          d.conditionalOpenItems.length
            ? gridTable(
                ["Open item", "Responsible", "Agreed due date"],
                d.conditionalOpenItems.map((i) => [
                  `${esc(i.description)}${i.location ? ` (${esc(i.location)})` : ""}`,
                  cell(i.responsible_party_name ?? "Unassigned"),
                  i.due_date ? esc(docDate(i.due_date)) : "&mdash;",
                ]),
                ["52%", "28%", "20%"]
              )
            : ""
        }`
      )
    : "";

  const signature = safeSignatureDataUri(d.acknowledgementSignatureDataUri);
  const acknowledgement = d.acknowledgedAt
    ? kvTable([
        ["Acknowledged", docDateTime(d.acknowledgedAt)],
        ["Recorded", d.acknowledgedOnBehalf ? "By JAGS staff on behalf of the client" : "By the client"],
        ...(d.acknowledgementEvidenceName ? ([["Supporting file", d.acknowledgementEvidenceName]] as [string, string][]) : []),
      ])
    : `<p class="note">Awaiting the client's formal acknowledgement of receipt.</p>`;

  return documentHtml({
    title: `${d.certificateNumber} Handover Certificate`,
    branding: d.branding,
    body: `
  ${outcome}
  ${section(
    "Data book",
    kvTable([
      ["Document number", d.bookNumber],
      ["Title", d.bookTitle],
      ["Revision", d.bookRevision],
      ["Project", d.projectName],
    ])
  )}
  ${section(
    "Certified package",
    `${kvTable([["SHA-256 fingerprint", d.packageSha256]])}<p class="small">Compare this fingerprint with any copy of the handover package received elsewhere to verify that it is unmodified.</p>`
  )}
  ${conditions}
  ${section("Client acknowledgement", acknowledgement, "keep")}
  ${section(
    "Issue and receipt",
    signatureGrid([
      { role: "Issued by", organisation: "JAGS Assurance", name: d.issuedByName, recorded: d.issuedByName ? "Issued electronically in QMP Inspect" : null, date: d.issuedDate },
      {
        role: "Received for the client",
        organisation: d.receivedByCompany ?? d.organizationName,
        name: d.receivedByName,
        signature,
        recorded: d.acknowledgedAt && !signature ? (d.acknowledgedOnBehalf ? "Receipt recorded by JAGS staff on behalf of the client" : "Receipt acknowledged electronically in QMP Inspect") : signature ? null : "Awaiting the client's acknowledgement",
        tone: d.acknowledgedAt && !d.acknowledgedOnBehalf ? "ok" : "warn",
        date: d.acknowledgedAt,
      },
    ]),
    "sig-section"
  )}
  ${verifyBlockHtml(d.verifyQrDataUri ?? null, d.verifyUrl ?? null, esc)}`,
  });
}
