// The printable HTML for an Inspection Report (R63-R65, R108): the A4 document a client receives for one
// completed inspection, distinct from the IRN (which only confirms the release). The look comes from
// documentDesign.ts; this module only supplies the content.

import type { InspectionReportLinkedDocument } from "./linkedDocuments";
import {
  cell,
  docDate,
  documentHtml,
  esc,
  formatLocation,
  gridTable,
  kvTable,
  photoGrid,
  resultPanel,
  section,
  signatureGrid,
  type DocumentIdentity,
  type SignatureCard,
} from "./documentDesign";

export { formatLocation };

export interface InspectionReportResult {
  itemNumber: string;
  description: string;
  result: "yes" | "no" | "na";
  comment: string | null;
}

export interface InspectionReportPhoto {
  caption: string | null;
  /** The checklist item this photo is proof for ("Item 2 — …"); null/absent = the inspection as a whole. */
  itemLabel?: string | null;
  /** Already-fetched image bytes as a data: URI — the worker downloads from Storage and inlines
   *  it, so the PDF is a self-contained, permanent record with no dependency on a signed URL. */
  dataUri: string;
}

export interface VerifiedInstrument { name: string; tag: string | null; cert: string | null; due: string | null }
export interface VerifiedMaterial { description: string; heat: string | null; batch: string | null; cert: string | null }
export interface VerifiedWelder { id: string; wpq: string | null; expiry: string | null }

export interface InspectionReportData {
  /** Signing details (inspection_records.signed_by_name / signed_at / witness_*). */
  signedByName?: string | null;
  signedAt?: Date | null;
  witnessName?: string | null;
  /** Data URL (drawn signature) or plain text. */
  witnessSignature?: string | null;
  instruments?: VerifiedInstrument[];
  materials?: VerifiedMaterial[];
  welders?: VerifiedWelder[];
  recordNumber: string;
  /** Attempt count for this activity (0-indexed) — drives the Document Control "REV" cell, same
   *  idea as the ITP PDF's own `itps.revision`, scoped to re-inspections of this one activity. */
  revision: number | string;
  activity: string;
  projectName: string;
  /** Best-effort, only used for the client logo's alt text when branding shows one. */
  organizationName?: string | null;
  itpNumber: string | null;
  location: string | null;
  inspectionDate: string;
  overallResult: "pass" | "fail" | "partial" | null;
  discipline: string | null;
  notes: string | null;
  /** Human-approved AI-drafted (or hand-written) conclusion text, saved via saveInspectionNarrativeAction. Falls back to buildConclusion()'s factual sentence when null. */
  narrative: string | null;
  /** The governing ITP item's `reference_spec` (drawing / specification callout), if the record is
   *  linked to one. Feeds the Traceability table's "Drawing / specification" row; omitted when null. */
  referenceSpec?: string | null;
  /** R64/R103/R125 frozen traceability header fields — read directly off inspection_records
   *  (never live-joined), so the PDF reflects exactly what was in force at inspection time even if
   *  the source project/ITP/drawing has since changed. All optional/best-effort. */
  clientName?: string | null;
  applicableStandard?: string | null;
  governingDrawingReference?: string | null;
  governingDrawingRevision?: string | null;
  /** IRN number already issued against this inspection record, if any — drives the FIELD RESULT
   *  banner's hold-release wording. Null/undefined means no IRN has been issued yet. */
  irnNumber?: string | null;
  results: InspectionReportResult[];
  /** Vault documents linked to individual checklist items (name, status, link/reference). */
  linkedDocuments?: InspectionReportLinkedDocument[];
  photos: InspectionReportPhoto[];
  /** Photos that exist on the record but are NOT in this report (too large / over the cap / unreadable). */
  skippedPhotos?: string[];
  approvals: SignatureCard[];
  inspectorName?: string | null;
  generatedAt: Date;
  /**
   * Drives the letterhead/footer per the organisation's engagement_mode (Reqs R113-R118) — see
   * orgBranding.ts. Optional/undefined renders exactly as jags_led (today's unchanged branding).
   */
  branding?: InspectionReportBranding;
}

export interface InspectionReportBranding {
  engagementMode: "jags_led" | "co_branded" | "white_label";
  logoUrl: string | null;
  /** Org-configured accent colors (organizations.brand_primary_color/brand_accent_color), only ever
   *  set outside jags_led mode (see orgBranding.ts) — overrides the --burgundy/--gold CSS variables
   *  below when present. A real gap found live: this template previously always rendered in JAGS's
   *  fixed burgundy/gold regardless of the org's own configured branding colors. */
  brandPrimaryColor?: string | null;
  brandAccentColor?: string | null;
}

const RESULT: Record<"yes" | "no" | "na", string> = {
  yes: '<span class="ok">PASS</span>',
  no: '<span class="bad">FAIL</span>',
  na: '<span class="muted">N/A</span>',
};

/** A factual, template-built summary from the record's own real data — not AI-generated, so it
 *  never states anything the record doesn't actually show. */
function buildConclusion(data: InspectionReportData): string {
  const resultLabel = data.overallResult === "pass" ? "PASS" : data.overallResult === "fail" ? "FAIL" : "PARTIAL";
  const scope = data.activity;
  const itpClause = data.itpNumber ? ` in accordance with ${data.itpNumber}` : "";
  const complianceClause =
    data.overallResult === "pass"
      ? "All inspected items comply with the specified requirements."
      : data.overallResult === "fail"
        ? "One or more inspected items did not comply with the specified requirements."
        : data.results.some((r) => r.result === "no")
          ? "One or more inspected items did not comply with the specified requirements; see the results above."
          : "Not every item could be confirmed; see the results above.";
  return `The inspection "${scope}" has been completed${itpClause}. ${complianceClause} The inspection status is ${resultLabel}.`;
}

/** Builds the excerpt-based reason text for the outcome panel directly from the record's own
 *  data — never invents or parses numeric values out of free text, just quotes what the inspector
 *  actually recorded. */
function buildFieldResultReason(data: InspectionReportData): string {
  const failures = data.results.filter((r) => r.result === "no");

  // Beyond a few, the full text belongs in the results table, not in the summary panel.
  if (failures.length > 3) return `${failures.length} items did not pass (items ${failures.map((r) => r.itemNumber).join(", ")}). See the inspection results for details.`;
  if (failures.length > 0) {
    const excerpts = failures.map((r) => {
      const label = r.itemNumber ? `Item ${r.itemNumber}` : "Item";
      const desc = r.description ? ` (${r.description})` : "";
      const comment = r.comment ? ` recorded No: ${r.comment}` : " recorded No.";
      return `${label}${desc}${comment}`;
    });
    return excerpts.join(" ");
  }

  if (data.overallResult === "fail") {
    return "One or more items did not meet the acceptance criteria.";
  }

  return "All checklist items met the stated acceptance criteria.";
}

/** The outcome in one panel: result, whether the hold is released (and by which IRN), why, and the counts. */
function renderOutcome(data: InspectionReportData): string {
  const failed = data.results.filter((r) => r.result === "no").length;
  const stats: [string, number][] = [
    ["Checks", data.results.length],
    ["Failed", failed],
    ["N/A", data.results.filter((r) => r.result === "na").length],
  ];
  const reason = buildFieldResultReason(data);
  if (data.overallResult === "pass") {
    return resultPanel("ok", "PASS", `${data.irnNumber ? `Hold released by ${data.irnNumber}.` : "Hold release pending: the release note has not been issued yet."} ${reason}`, stats);
  }
  if (data.overallResult === "fail") return resultPanel("bad", "FAIL", `Hold not released; a release note cannot be issued. ${reason}`, stats);
  if (data.overallResult === "partial") return resultPanel("warn", "PARTIAL", `Hold not released; the inspection is incomplete. ${failed ? reason : ""}`.trim(), stats);
  return resultPanel("warn", "IN PROGRESS", "This inspection has not been completed.", stats);
}

/** Each fact appears once. Rows without data are left out; the date is in the title block. */
function renderDetails(data: InspectionReportData): string {
  const drawing = data.governingDrawingReference
    ? `${data.governingDrawingReference}${data.governingDrawingRevision ? ` (Rev ${data.governingDrawingRevision})` : ""}`
    : null;
  const rows: [string, string | null][] = [
    ["Client", data.clientName ?? null],
    ["Project", data.projectName],
    ["Inspection and test plan", data.itpNumber],
    ["Activity", data.activity],
    ["Discipline", data.discipline],
    ["Location", formatLocation(data.location)],
    ["Applicable standard", data.applicableStandard ?? null],
    ["Drawing / specification", [drawing, data.referenceSpec ?? null].filter(Boolean).join(" / ") || null],
    ["Inspected by", data.inspectorName ?? null],
  ];
  return section("Inspection details", kvTable(rows.filter(([, v]) => Boolean(v))));
}

/** "[Register override] reason" is how the app stores it; print it as a sentence. */
function readableComment(comment: string | null): string | null {
  return comment ? comment.replace(/^\[Register override\]\s*/i, "Register override: ") : null;
}

function renderResults(results: InspectionReportResult[]): string {
  return section(
    "Inspection results",
    results.length
      ? gridTable(
          ["No.", "Check", "Result", "Comment / evidence"],
          results.map((r) => [`<b>${cell(r.itemNumber)}</b>`, cell(r.description), RESULT[r.result], cell(readableComment(r.comment))]),
          ["8%", "46%", "11%", "35%"]
        )
      : '<p class="muted">No checklist items were recorded.</p>'
  );
}

function renderVerifiedAgainst(data: InspectionReportData): string {
  const table = (title: string, heads: string[], rows: (string | null)[][]): string =>
    rows.length === 0 ? "" : `<h3>${esc(title)}</h3>${gridTable(heads, rows.map((r) => r.map((c) => cell(c))))}`;
  const body = [
    table("Instruments", ["Instrument", "Tag", "Certificate", "Calibration due"], (data.instruments ?? []).map((i) => [i.name, i.tag, i.cert, i.due ? docDate(i.due) : null])),
    table("Materials", ["Description", "Heat no.", "Batch no.", "Certificate"], (data.materials ?? []).map((m) => [m.description, m.heat, m.batch, m.cert])),
    table("Welders", ["Welder ID", "WPQ", "Qualification expiry"], (data.welders ?? []).map((w) => [w.id, w.wpq, w.expiry ? docDate(w.expiry) : null])),
  ].join("");
  return body ? section("Verified against", body) : "";
}

/** Documents linked to individual checklist items: item, name, vault status and link/reference. */
export function renderLinkedDocuments(docs: InspectionReportLinkedDocument[] | undefined): string {
  if (!docs || docs.length === 0) return "";
  return section(
    "Linked documents",
    gridTable(
      ["Item", "Document", "Status", "Reference"],
      docs.map((d) => [
        cell(d.itemNumber),
        d.url && /^https?:\/\//i.test(d.url) ? `<a href="${esc(d.url)}">${esc(d.title)}</a>` : esc(d.title),
        cell(d.statusLabel),
        cell(d.reference),
      ]),
      ["8%", "46%", "22%", "24%"]
    )
  );
}

function renderPhotos(photos: InspectionReportPhoto[], skipped: string[] = []): string {
  if (photos.length === 0 && skipped.length === 0) return "";
  const note = skipped.length
    ? `<p class="small" style="margin-top:6px">${skipped.length} photo(s) are recorded on this inspection but are not shown here (too large, over the per-report limit, or unreadable): ${esc(skipped.slice(0, 20).join("; "))}${skipped.length > 20 ? "; ..." : ""}. They remain in the inspection record.</p>`
    : "";
  return section("Evidence photos", photoGrid(photos.map((p) => ({ dataUri: p.dataUri, label: p.itemLabel ?? "Whole inspection", caption: p.caption }))) + note);
}

export function inspectionReportIdentity(data: InspectionReportData, contentHash?: string): DocumentIdentity {
  return {
    documentType: "Inspection Report",
    subject: [data.clientName || data.organizationName, data.projectName].filter(Boolean).join(" · "),
    docNo: data.recordNumber,
    revision: data.revision ?? 0,
    dateLabel: "Inspected",
    date: docDate(data.inspectionDate),
    status: data.overallResult ? "Final" : "Draft",
    organizationName: data.organizationName,
    branding: data.branding,
    contentHash,
    generatedAt: data.generatedAt,
  };
}

export function buildInspectionReportHtml(data: InspectionReportData): string {
  return documentHtml({
    title: `${data.recordNumber} Inspection Report`,
    branding: data.branding,
    watermark: data.overallResult ? null : "DRAFT",
    body: `
  ${renderOutcome(data)}
  ${renderDetails(data)}
  ${renderResults(data.results)}
  ${renderVerifiedAgainst(data)}
  ${renderLinkedDocuments(data.linkedDocuments)}
  ${renderPhotos(data.photos, data.skippedPhotos)}
  ${data.notes ? section("Notes", `<p class="note">${esc(data.notes)}</p>`, "keep") : ""}
  <div class="keep">
  ${section("Conclusion", `<p class="note">${esc(data.narrative || buildConclusion(data))}</p>`)}
  ${section(
    "Approvals and signatures",
    signatureGrid(data.approvals),
    "sig-section"
  )}
  </div>`,
  });
}
