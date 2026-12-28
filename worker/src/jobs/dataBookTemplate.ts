// Renders the printable HTML for a project's Data Book (R86, R108) in the Jags Assurance Data Book
// reference layout (Jags_Assurance_Data_Book_Reference.pdf), in the reference's order:
//   Part A  Document control — cover, control & authorization, revision/distribution/status,
//           contents, scope and terminology
//   Part B  Evidence register — master record register (one row per ITP activity record) + totals
//   Part C  Records — per-ITP inspection & test records, then materials, welding, calibration,
//           nonconformance, punch list / completion
//   Part D  Release controls — readiness & hard gates, final completeness certification,
//           final acceptance & handover
// The same template renders every issue state: a Draft/compiled book carries a DRAFT watermark and
// "NOT READY"/unsigned wording until the book is issued; an issued book reads FINAL. Everything is
// real project data — nothing here is illustrative placeholder text. Readiness figures mirror
// apps/web/lib/databook/readiness.ts (the worker can't import it — see renderDataBookPdf.ts).

import {
  brandLogos,
  cell,
  docDate,
  documentHtml,
  esc as escapeHtml,
  resultPanel,
  sentenceCase,
  signatureGrid,
  type DocumentIdentity,
} from "./documentDesign";

export interface DataBookPdfCategory {
  label: string;
  ready: number;
  total: number;
  percentage: number;
}

/** R88 — one row of the "Breakdown by service / discipline" table, mirroring
 *  apps/web/lib/databook/discipline-breakdown.ts's DataBookDisciplineRow exactly. */
export interface DataBookPdfDisciplineRow {
  disciplineCode: string;
  disciplineName: string;
  itpCount: number;
  ncrCount: number;
  firstAttempts: number;
  firstTimePasses: number;
  firstTimePassRate: number | null;
}

export type DataBookRecordState = "Accepted" | "Accepted with comments" | "In review" | "Draft" | "Rejected" | "Missing";

export interface DataBookPdfIntervention {
  code: string;
  partyName: string;
  status: string;
  signedBy: string | null;
  signedAt: string | null;
  /** True when JAGS staff signed for this party. */
  onBehalf?: boolean;
}

export interface DataBookPdfActivity {
  itemNumber: string;
  activity: string;
  criteria: string | null;
  reference: string | null;
  method: string | null;
  interventions: DataBookPdfIntervention[];
  recordNumber: string | null;
  result: string | null;
  inspectionDate: string | null;
  inspector: string | null;
  irnNumber: string | null;
  state: DataBookRecordState;
  /** Attempt letter (A, B, ...) of the presented record: the final PASSING attempt when one exists. */
  attempt?: string | null;
  /** Number of earlier failed attempts of this activity (listed in the appendix). */
  earlierFailedCount?: number;
  /** Link to the filed inspection report of the presented record in the Document Vault (needs sign-in). */
  reportUrl?: string | null;
}

/** One earlier FAILED inspection attempt, listed in the Data Book appendix (the report stays filed in the vault). */
export interface DataBookPdfEarlierAttempt {
  itpNumber: string;
  itemNumber: string;
  activity: string;
  attempt: string;
  recordNumber: string;
  inspectionDate: string | null;
  inspector: string | null;
  result: string;
  /** Record number of the attempt that finally passed (null while still failing). */
  supersededByRecordNumber: string | null;
  /** Link to this attempt's filed report in the Document Vault. */
  reportUrl?: string | null;
}

export interface DataBookPdfItp {
  itpNumber: string;
  title: string;
  revision: number;
  status: string;
  phase: string;
  standard: string | null;
  preparedBy: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  acceptedBy: string | null;
  acceptedAt: string | null;
  activities: DataBookPdfActivity[];
}

export interface DataBookPdfCalibration {
  instrument: string;
  certNumber: string;
  calDate: string | null;
  dueDate: string;
  status: string;
}
export interface DataBookPdfWelder {
  welder: string;
  wps: string;
  ranges: string | null;
  expiry: string;
  status: string;
}
export interface DataBookPdfMaterial {
  description: string;
  heat: string | null;
  batch: string | null;
  po: string | null;
  certificate: string | null;
  approval: string;
  receipt: string;
  supplier?: string | null;
  quantity?: string | null;
  releasedAt?: string | null;
}
export interface DataBookPdfPersonnel {
  name: string;
  certification: string;
  certNumber: string | null;
  expiry: string;
  status: string;
}
export interface DataBookPdfStandalone {
  number: string;
  type: string;
  equipment: string;
  date: string | null;
  conclusion: string;
  clearance: string;
}
export interface DataBookPdfNcr {
  number: string;
  description: string;
  severity: string;
  status: string;
  closedAt: string | null;
  closedByName?: string | null;
  rootCause?: string | null;
  correctiveAction?: string | null;
  preventiveAction?: string | null;
  verificationNotes?: string | null;
  evidenceCount?: number;
}
export interface DataBookPdfPunch {
  description: string;
  location: string | null;
  status: string;
  dueDate: string | null;
  closedAt: string | null;
  priority: string | null;
  source: string | null;
  responsibleParty: string | null;
  closingEvidence: string | null;
  verificationNotes: string | null;
  verifiedBy: string | null;
}

/** "Rev n" label for the book itself (shared by body and footer). */
export function formatBookRevision(revision: number | string | null | undefined): string {
  const n = Number(revision);
  return `Rev ${Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0}`;
}

export function bookRevLabel(data: { bookRevision?: number }): string {
  return formatBookRevision(data.bookRevision);
}

export interface DataBookPdfData {
  bookNumber: string;
  /** data_books.revision (numeric); printed as "Rev n". Defaults to 0 when absent. */
  bookRevision?: number;
  title: string;
  status: "draft" | "compiled" | "issued";
  projectName: string;
  projectNumber: string;
  organizationName: string | null;

  /** The gating categories, in display order — same set readiness.ts's `isReady`/`overallPercentage`
   *  are computed from. */
  categories: DataBookPdfCategory[];
  /** Informational only, excluded from overallPercentage. */
  handoverCertificate: DataBookPdfCategory;
  disciplineBreakdown: DataBookPdfDisciplineRow[];
  openPunchItems: number;
  overallPercentage: number;
  isReady: boolean;

  compiledAt: string | null;
  compiledBy: string | null;
  overrideReason: string | null;
  overrideBy: string | null;
  /** Conditional handover per the handover certificate (not inferred from override_reason). */
  isConditional?: boolean;
  /** Normalised override_items (all failing readiness categories), see dataBookHelpers. */
  overrideCategories?: Array<{ category: string; label: string; count: number; items: string[] }>;
  /** handover_certificates.issued_date / issuing user, for issued books. */
  issuedDate?: string | null;
  issuedByName?: string | null;
  /** True when an already-issued book is re-rendered on request (same revision). */
  reprint?: boolean;

  itps: DataBookPdfItp[];
  /** Project site / location text, and the parties on the project (for the distribution register). */
  siteLocation: string | null;
  parties: { name: string; partyType: string }[];
  calibrations: DataBookPdfCalibration[];
  welders: DataBookPdfWelder[];
  materials: DataBookPdfMaterial[];
  personnel?: DataBookPdfPersonnel[];
  standalone?: DataBookPdfStandalone[];
  ncrs: DataBookPdfNcr[];
  punchItems: DataBookPdfPunch[];
  /** Earlier failed inspection attempts per activity (appendix). Empty / absent = no appendix page. */
  earlierAttempts?: DataBookPdfEarlierAttempt[];

  generatedAt: Date;
  /**
   * Drives the letterhead/footer per the organisation's engagement_mode (Reqs R113-R118) — see
   * orgBranding.ts. Optional/undefined renders exactly as jags_led (today's unchanged branding).
   */
  branding?: DataBookPdfBranding;
}

export interface DataBookPdfBranding {
  engagementMode: "jags_led" | "co_branded" | "white_label";
  logoUrl: string | null;
  /** The organisation's own colours (co-branded / white-label only); replace the JAGS colours. */
  brandPrimaryColor?: string | null;
  brandAccentColor?: string | null;
}

const ISSUE_PURPOSE: Record<DataBookPdfData["status"], string> = {
  draft: "Draft",
  compiled: "For Review",
  issued: "Final",
};

/** An issued book that was compiled with outstanding items is a Conditional Handover, never an unqualified Final. */
function issuePurpose(data: Pick<DataBookPdfData, "status" | "isConditional">): string {
  return data.status === "issued" && data.isConditional ? "Final, conditional handover" : ISSUE_PURPOSE[data.status];
}

/** minor_ncr -> "Minor NCR". Observations stay out of readiness and the open-NCR exceptions count. */
function severityLabel(severity: string): string {
  if (severity === "major_ncr") return "Major NCR";
  if (severity === "minor_ncr") return "Minor NCR";
  if (severity === "observation") return "Observation";
  return severity.replace(/_/g, " ");
}

/** A record number, linked to its filed vault document when there is one (printed as plain text otherwise). */
function recordRef(recordNumber: string, url: string | null | undefined): string {
  const text = escapeHtml(recordNumber);
  return url ? `<a href="${escapeHtml(url)}">${text}</a>` : text;
}


const fmtDate = docDate;
const fmtDmy = docDate;

function table(headers: string[], rows: string[][], widths?: string[], variant?: "sig"): string {
  const head = headers.map((h, i) => `<th${widths?.[i] ? ` style="width:${widths[i]}"` : ""}>${escapeHtml(h)}</th>`).join("");
  const body = rows.map((r) => `<tr${variant === "sig" ? ' style="page-break-inside:avoid;break-inside:avoid"' : ""}>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("");
  return `<table class="grid${variant === "sig" ? " sig" : ""}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

/** Section numbers for the book being rendered ("1", "2", ... and "A" for the appendix), set once per render
 *  from the contents list so every heading, the index and cross-references use the same numbers. */
let sectionNumbers: Record<string, string> = {};

/** What supports a register and how it was checked: one compact note instead of two headed paragraphs. */
function sectionNotes(evidence: string, check: string): string {
  return `<div class="note"><b>Supporting evidence:</b> ${escapeHtml(evidence)}<br /><b>Acceptance check:</b> ${escapeHtml(check)}</div>`;
}

function numberedTitle(id: string, title: string): string {
  const n = sectionNumbers[id];
  return n ? `${n}. ${title}` : title;
}

function page(id: string, part: string, title: string, intro: string | null, body: string, follow = false): string {
  // `.mk` is an invisible 1px marker: the renderer reads it back from a first-pass PDF to learn which
  // physical page each section starts on, so the contents page can print real page numbers.
  return `
  <section class="page${follow ? " follow" : ""}" id="${id}">
    <span class="mk">§${id}§</span>
    <div class="part">${escapeHtml(part)}</div>
    <h1>${escapeHtml(numberedTitle(id, title))}</h1>
    ${intro ? `<p class="lead">${escapeHtml(intro)}</p>` : ""}
    ${body}
  </section>`;
}

const STATE_CLASS: Record<DataBookRecordState, string> = {
  Accepted: "ok",
  "Accepted with comments": "ok",
  "In review": "warn",
  Draft: "warn",
  Rejected: "bad",
  Missing: "bad",
};

function stateBadge(state: DataBookRecordState): string {
  return `<span class="nowrap ${STATE_CLASS[state]}">${escapeHtml(state)}</span>`;
}

function distinct(values: Array<string | null | undefined>): string | null {
  const v = [...new Set(values.filter(Boolean) as string[])];
  return v.length ? v.join(", ") : null;
}

const PARTY_LABEL: Record<string, string> = {
  client: "Client",
  jags: "Inspection body",
  main_contractor: "Main contractor",
  subcontractor: "Subcontractor",
  tpi_lab: "Third-party inspection / laboratory",
};
const partyLabel = (type: string): string => PARTY_LABEL[type] ?? sentenceCase(type);

/** Title block and footer of the book, the same as on every other document. */
export function dataBookIdentity(data: DataBookPdfData, contentHash?: string): DocumentIdentity {
  const status =
    data.status === "issued" ? `${data.isConditional ? "Final, conditional" : "Final"}${data.reprint ? " (reprint)" : ""}` : data.status === "compiled" ? "For review, not issued" : "Draft, not issued";
  return {
    documentType: "Project Data Book",
    subject: [data.organizationName, data.projectNumber, data.projectName].filter(Boolean).join(" · "),
    docNo: data.bookNumber,
    revision: String(data.bookRevision ?? 0),
    date: bookIssueDate(data),
    dateLabel: data.status === "issued" ? "Issue date" : "Compiled",
    status,
    organizationName: data.organizationName,
    branding: data.branding,
    contentHash,
    generatedAt: data.generatedAt,
  };
}

function bookIssueDate(data: DataBookPdfData): string {
  return docDate(data.status === "issued" ? (data.issuedDate ?? data.compiledAt ?? data.generatedAt) : (data.compiledAt ?? data.generatedAt));
}

export function buildDataBookPdfHtml(data: DataBookPdfData, pageMap: Record<string, number> = {}): string {
  const issueDate = bookIssueDate(data);
  const projectLabel = `${data.projectNumber}, ${data.projectName}`;
  const allActivities = data.itps.flatMap((itp) => itp.activities.map((a) => ({ itp, a })));

  // ── Master register totals (the reference's "Scenario totals" paragraph, from real data) ─────
  const planned = allActivities.length;
  const count = (s: DataBookRecordState) => allActivities.filter(({ a }) => a.state === s).length;
  const accepted = count("Accepted") + count("Accepted with comments");
  const inReview = count("In review");
  const draft = count("Draft");
  const rejected = count("Rejected");
  const missing = count("Missing");
  const received = planned - missing;
  const pct = (n: number, d: number) => (d === 0 ? "n/a" : `${((n / d) * 100).toFixed(1)}%`);

  const partyNames = (type: string) => data.parties.filter((p) => p.partyType === type).map((p) => escapeHtml(p.name)).join(", ");

  // ── Contents ────────────────────────────────────────────────────────────────────────────────
  const itpSectionIds = data.itps.map((_, i) => `rec-itp-${i}`);
  const registerChunks: Array<{ id: string; from: number; to: number }> = [];
  for (let i = 0; i < Math.max(allActivities.length, 1); i += 10) {
    registerChunks.push({ id: `register-${i / 10}`, from: i + 1, to: Math.min(i + 10, Math.max(allActivities.length, 1)) });
  }
  const toc: Array<[string, string]> = [
    ["cover", "Cover"],
    ["control", "Document control and authorization"],
    ["revision", "Revision, distribution and issue status"],
    ["contents", "Contents"],
    ["scope", "Scope, terminology and configuration"],
    ["applicability", "Applicability and governing requirements"],
    ["schema", "Master record register and record schema"],
    ...registerChunks.map((c): [string, string] => [c.id, `Master record register entries ${String(c.from).padStart(2, "0")} to ${String(c.to).padStart(2, "0")}`]),
    ...data.itps.map((itp, i): [string, string] => [itpSectionIds[i], `Inspection and testing records: ${itp.itpNumber}`]),
    ["materials", "Materials and traceability"],
    ["welding", "Welding and joining records"],
    ["calibration", "Calibration and regulated certificates"],
    ["personnel", "Personnel certifications"],
    ["standalone", "Standalone inspections and FAT"],
    ["ncrs", "Nonconformances, deviations and exceptions"],
    ["punch", "Mechanical completion and punch list"],
    ["readiness", "Readiness calculations and hard gates"],
    ["certification", "Final completeness certification"],
    ["acceptance", "Final acceptance and handover record"],
    ["manifest", "Issue manifest and transmittal"],
    ...((data.earlierAttempts ?? []).length > 0 ? ([["attempts", "Earlier failed inspection attempts"]] as Array<[string, string]>) : []),
  ];
  // Number the sections in contents order (the cover is unnumbered; the appendix is lettered).
  sectionNumbers = {};
  {
    let n = 0;
    for (const [id] of toc) {
      if (id === "cover") continue;
      sectionNumbers[id] = id === "attempts" ? "A" : String(++n);
    }
  }

  // ── Part A ──────────────────────────────────────────────────────────────────────────────────
  const cover = `
  <section class="page cover" id="cover">
    <span class="mk">§cover§</span>
    <div class="cover-head">
      <div class="cover-logos">${brandLogos(data).map((l) => `<img src="${escapeHtml(l.src)}" alt="${escapeHtml(l.alt)}" />`).join("")}</div>
      <div class="cover-client">${escapeHtml(data.organizationName ?? "JAGS Assurance")}</div>
      <h1 class="cover-title">Project Data Book</h1>
      <div class="cover-project">${escapeHtml(data.projectName)}</div>
      <div class="cover-issue">${escapeHtml(issuePurpose(data))} issue &middot; ${escapeHtml(bookRevLabel(data))} &middot; ${escapeHtml(issueDate)}</div>
    </div>
    <p class="lead">${escapeHtml(data.title)}. Controlled package of inspection, test and completion records with an index, traceability and release evidence.</p>
    ${table(
      ["Document control", ""],
      [
        ["Document number", escapeHtml(data.bookNumber)],
        ["Revision and issue date", `${bookRevLabel(data)}, ${issueDate}`],
        ["Project", escapeHtml(projectLabel)],
        ["Inspection and test plans", data.itps.map((i) => escapeHtml(i.itpNumber)).join(", ") || "None"],
        ["Equipment scope", data.itps.map((i) => escapeHtml(i.title)).join("; ") || "—"],
        ["Records in book", `${planned} activity records across ${data.itps.length} ITP${data.itps.length === 1 ? "" : "s"}`],
        ["Volume", "1 of 1"],
        ["Document owner", "JAGS Assurance"],
      ],
      ["32%", "68%"]
    )}
    <p class="note">${
      data.status === "issued"
        ? data.isConditional
          ? "CONDITIONAL HANDOVER. Issued with the outstanding conditions listed in Part D; this is not an unqualified final completeness certificate. Printed copies are uncontrolled."
          : `FINAL ISSUE. Issued on ${issueDate}; registers are evaluated as at that date.${data.reprint ? " This is a reprint of the issued revision." : ""} Printed copies are uncontrolled.`
        : data.status === "compiled"
          ? "FOR REVIEW — NOT ISSUED. Compiled for review; it becomes final only when issued. Unsigned fields and incomplete records are shown as such. This is not a certificate of completeness."
          : "DRAFT — NOT FOR ISSUE. Records are listed as they stand at generation time; unsigned fields and incomplete records are shown as such. This is not a certificate of completeness."
    }</p>
  </section>`;

  const itpApprovalRows = data.itps.map((itp) => [
    escapeHtml(itp.itpNumber) + ` Rev ${itp.revision}`,
    cell(itp.preparedBy),
    itp.reviewedBy ? `${escapeHtml(itp.reviewedBy)}<br /><small>${fmtDate(itp.reviewedAt)}</small>` : "Not performed",
    itp.approvedBy ? `${escapeHtml(itp.approvedBy)}<br /><small>${fmtDate(itp.approvedAt)}</small>` : "Not performed",
    itp.acceptedBy ? `${escapeHtml(itp.acceptedBy)}<br /><small>${fmtDate(itp.acceptedAt)}</small>` : "Not requested",
  ]);

  const control = page(
    "control",
    "Part A: document control",
    "Document control and authorization",
    "The cover identifies the book. This control sheet identifies the accountable organizations and the approval route.",
    `
    ${table(
      ["Item", "Detail"],
      [
        ["Client", cell(data.organizationName)],
        ["Project", escapeHtml(projectLabel)],
        ["Site", cell(data.siteLocation)],
        ["Main contractor", partyNames("main_contractor") || "—"],
        ...(data.materials.some((m) => m.po)
          ? [["Purchase orders", [...new Set(data.materials.map((m) => m.po).filter(Boolean))].map((p) => escapeHtml(p as string)).join(", ")]]
          : []),
        ["Inspection and test plans", data.itps.map((i) => escapeHtml(i.itpNumber)).join(", ") || "None"],
        ["Scope boundary", data.itps.map((i) => escapeHtml(i.title)).join("; ") || "—"],
        ["Language and classification", "English; project distribution"],
        ["Requirements baseline", "Approved ITPs listed in Part C at their stated revision"],
      ],
      ["32%", "68%"]
    )}
    <h3>Prepared, reviewed and approved</h3>
    ${table(
      ["Function", "Name", "Decision", "Date"],
      [
        ["Prepared by", cell(data.compiledBy), data.compiledBy ? "Compiled in QMP Inspect" : "Unsigned", fmtDate(data.compiledAt)],
        ["QA review", cell(distinct(data.itps.map((i) => i.reviewedBy))), data.itps.some((i) => i.reviewedBy) ? "Reviewed (ITP review step)" : "Not performed", fmtDate(data.itps.map((i) => i.reviewedAt).filter(Boolean).sort().pop() ?? null)],
        ["Technical review", cell(distinct(data.itps.map((i) => i.approvedBy))), data.itps.some((i) => i.approvedBy) ? "Approved (ITPs)" : "Not performed", fmtDate(data.itps.map((i) => i.approvedAt).filter(Boolean).sort().pop() ?? null)],
        ["Release for handover", cell(data.issuedByName ?? data.overrideBy), data.status === "issued" ? "Issued" : "Not performed", data.status === "issued" ? issueDate : "—"],
        ["Client acceptance", cell(distinct(data.itps.map((i) => i.acceptedBy))), data.itps.some((i) => i.acceptedBy) ? "Accepted (ITPs)" : data.status === "issued" ? "Per handover record" : "Not requested", fmtDate(data.itps.map((i) => i.acceptedAt).filter(Boolean).sort().pop() ?? null)],
      ],
      ["24%", "28%", "30%", "18%"]
    )}
    <h3>Approval of each ITP behind this book</h3>
    ${itpApprovalRows.length > 0 ? table(["ITP", "Prepared by", "Reviewed", "Approved", "Client accepted"], itpApprovalRows) : "<p>No ITPs on this project.</p>"}
    <p class="small">Preparation, technical approval and client acceptance are separate decisions. Each records the person, role and date; a typed name alone is not verified approval.</p>`
  );

  const revision = page(
    "revision",
    "Part A: document control",
    "Revision, distribution and issue status",
    "Book revisions and individual record revisions are controlled independently. Issuing a new book must not rewrite the history of its source records.",
    `
    ${table(
      ["Rev", "Date", "Description", "Written by", "Checked by", "Approved by", "Status"],
      [
        [
          bookRevLabel(data),
          issueDate,
          `${escapeHtml(issuePurpose(data))} issue`,
          `${cell(data.compiledBy)}<br /><small>${fmtDate(data.compiledAt)}</small>`,
          `${cell(distinct(data.itps.map((i) => i.reviewedBy)))}<br /><small>${fmtDate(data.itps.map((i) => i.reviewedAt).filter(Boolean).sort().pop() ?? null)}</small>`,
          `${cell(data.issuedByName ?? data.overrideBy ?? distinct(data.itps.map((i) => i.approvedBy)))}<br /><small>${data.status === "issued" ? issueDate : "—"}</small>`,
          data.status === "issued" ? "Issued" : "Unsigned draft",
        ],
      ],
      ["7%", "12%", "19%", "17%", "17%", "17%", "11%"],
      "sig"
    )}
    <p class="small">Written = who compiled the book. Checked = who reviewed the ITPs behind it. Approved = who released the book (the ITP approver until it is issued). Each prior revision keeps its own row in the revision register of the filed copy.</p>
    <h3>Distribution register</h3>
    ${table(
      ["Recipient", "Purpose", "Issue reference", "Received by / date"],
      data.parties.length > 0
        ? data.parties.map((p) => [
            `${escapeHtml(p.name)}<br /><small>${escapeHtml(partyLabel(p.partyType))}</small>`,
            data.status === "issued" ? "Project handover issue" : "Review of output and records",
            data.status === "issued" ? escapeHtml(data.bookNumber) : "Not issued",
            "&nbsp;",
          ])
        : [["—", "—", "Not issued", "Not applicable"]],
      ["30%", "30%", "20%", "20%"]
    )}
    <h3>Status of this book</h3>
    <ul>
      <li>Issue purpose: Draft, For Review, For Acceptance, Final or As-Built. <b>This book: ${escapeHtml(issuePurpose(data))}.</b></li>
      <li>Record state: Draft, In review, Accepted, Rejected or Missing, as shown in the master register.</li>
      <li>Review decision: Pending, Accepted, Accepted with Comments, Revise and Resubmit or Rejected, recorded per ITP review step and client acceptance.</li>
      <li>Package gate: Not Ready, Ready for QA, Ready for Client, Ready for Release, Released or Superseded. <b>This book: ${data.isReady ? "Ready for release" : "Not ready; see Readiness calculations and hard gates"}.</b></li>
    </ul>
    <p>Issue each version with a manifest and transmittal. Retain prior issues under the agreed retention policy. Printed copies are uncontrolled unless the project registers and controls them.</p>`
  );

  const contents = page(
    "contents",
    "Part A: document control",
    "Contents",
    "This index is the reading route for the book. The master record register separately controls individual deliverables.",
    `<ol class="toc">${toc
      .map(([id, label]) => `<li><a href="#${id}"><span>${sectionNumbers[id] ? `${escapeHtml(sectionNumbers[id])}. ` : ""}${escapeHtml(label)}</span><i></i><b>${pageMap[id] ?? ""}</b></a></li>`)
      .join("")}</ol>
    <p class="small">All page references use the physical page count, including the cover. They are regenerated on every export.</p>`
  );

  const scope = page(
    "scope",
    "Part A: document control",
    "Scope, terminology and configuration",
    "One configurable evidence system. Core controls apply to every book; conditional sections appear when the project has records of that kind.",
    `${table(
      ["Term", "Meaning in this book"],
      [
        ["Data Book", "Controlled package of records with an index, traceability and release evidence."],
        ["ITP", "Inspection and Test Plan: the approved list of activities, intervention points (H/W/R/S) and acceptance criteria."],
        ["IRN", "Inspection Release Note, issued once an inspection record is released."],
        ["Record state", "Accepted = record exists with a pass result and an issued IRN. In review = record exists, release pending. Draft = record opened with no result. Rejected = failed result. Missing = no record yet."],
        ["Core and conditional", "ITP, register and readiness sections are core. Materials, welding, calibration, NCR and punch-list sections list whatever the project has recorded."],
      ],
      ["24%", "76%"]
    )}
    <p>Unknown applicability is unresolved, not Not Applicable. A record that is missing is shown as missing; it is never hidden or counted as complete.</p>`
  );

  const categoryRows: string[][] = [
    ["Inspection and testing records (ITP activities)", String(allActivities.length), allActivities.length ? "Applicable" : "Unresolved", "Part C: Inspection and testing records"],
    ["Materials and traceability", String(data.materials.length), data.materials.length ? "Applicable" : "No records yet", "Part C: Materials and traceability"],
    ["Welding and joining (welder qualifications)", String(data.welders.length), data.welders.length ? "Applicable" : "No records yet", "Part C: Welding and joining records"],
    ["Calibration and regulated certificates", String(data.calibrations.length), data.calibrations.length ? "Applicable" : "No records yet", "Part C: Calibration"],
    ["Standalone inspections and FAT", String((data.standalone ?? []).length), (data.standalone ?? []).length ? "Applicable" : "No records yet", "Part C: Standalone inspections and FAT"],
    ["Nonconformance, deviation and exceptions", String(data.ncrs.length), data.ncrs.length ? "Applicable" : "None raised", "Part C: Nonconformance"],
    ["Mechanical completion and punch list", String(data.punchItems.length), data.punchItems.length ? "Applicable" : "None raised", "Part C: Mechanical completion"],
  ];
  const applicability = page(
    "applicability",
    "Part A: document control",
    "Applicability and governing requirements",
    "Treat applicability as an approved decision against a requirement instance. Hiding a section is not evidence that the requirement was evaluated.",
    `${table(["Record category", "Records", "Applicability", "Where recorded"], categoryRows, ["38%", "10%", "18%", "34%"])}
    <p>"No records yet" means that no decision on applicability has been recorded, not that the requirement does not apply. Not Applicable removes an approved instance from the denominator and remains visible in the applicability register. A waiver, concession or deferred deliverable remains a distinct exception; it must not silently disappear from completeness reporting. Regulatory obligations cannot be waived by an ordinary project approver.</p>`,
    true
  );

  const schema = page(
    "schema",
    "Part B: evidence register",
    "Master record register and record schema",
    "The register is the control point for every expected deliverable. A folder inventory cannot reveal records that were never submitted.",
    `${table(
      ["Field group", "Required fields"],
      [
        ["Identity", "Requirement instance ID; record number; title (activity); discipline; record type; section; organization."],
        ["Traceability", "Project; package (ITP); intervention points per party; related IRN and NCR references."],
        ["Requirement", "Reference clause and standard; acceptance criteria; responsible party."],
        ["Version and review", "ITP revision; lifecycle state; reviewer decision; superseded version."],
        ["Files and issue", "Inspection record and IRN; attachments; book and volume; form page."],
        ["Completion", "Evidence satisfaction; approvals; unresolved exceptions; included-in-manifest flag."],
      ],
      ["24%", "76%"]
    )}
    <p>Each row is one expected deliverable, here one ITP activity. Requirements may need multiple records, and one record may satisfy several mapped requirements. The following pages list the register in groups of ten; "Page" is where that activity's record starts.</p>`
  );

  // ── Part B — master register ────────────────────────────────────────────────────────────────
  const formPageOf = (itpIndex: number) => pageMap[itpSectionIds[itpIndex]] ?? "";
  const registerRowsAll = allActivities.map(({ itp, a }, i) => [
    `R${String(i + 1).padStart(2, "0")}`,
    a.recordNumber ? recordRef(a.recordNumber, a.reportUrl) : `${escapeHtml(itp.itpNumber)} / ${escapeHtml(a.itemNumber)}`,
    escapeHtml(a.activity),
    String(itp.revision),
    stateBadge(a.state),
    String(formPageOf(data.itps.indexOf(itp))),
  ]);
  const registerTotals = `${table(
    ["Planned", "Accepted", "In review", "Draft", "Rejected", "Missing"],
    [[planned, accepted, inReview, draft, rejected, missing].map(String)]
  )}<p>Records received: ${received} of ${planned} (${pct(received, planned)}). Accepted: ${accepted} of ${planned} (${pct(accepted, planned)}). Book readiness: <b>${data.isReady ? "Ready" : "Not ready"}</b>.</p>`;
  const registerPages = registerChunks.map((c) =>
    page(
      c.id,
      "Part B: evidence register",
      `Master record register entries ${String(c.from).padStart(2, "0")} to ${String(c.to).padStart(2, "0")}`,
      `${data.status === "issued" ? "Issued records" : "Working data, not final"}. All records belong to ${projectLabel}.`,
      `${registerRowsAll.length > 0 ? table(["Ref.", "Document", "Deliverable", "Rev", "State", "Page"], registerRowsAll.slice(c.from - 1, c.to), ["7%", "22%", "42%", "6%", "13%", "10%"]) : "<p>No ITP activities on this project yet.</p>"}
      ${registerTotals}`,
      true
    )
  );

  // ── Part C: per-ITP inspection and test records ────────────────────────────────────────────
  const itpPages = data.itps.map((itp, i) => {
    const rows = itp.activities.map((a) => {
      const intervention = a.interventions.length
        ? a.interventions
            .map((iv) => `<div><b>${escapeHtml(iv.code)}</b> ${escapeHtml(iv.partyName)}: ${iv.onBehalf ? "signed on behalf by JAGS" : escapeHtml(iv.status.replace(/_/g, " "))}${iv.signedBy ? ` (${escapeHtml(iv.signedBy)}, ${fmtDate(iv.signedAt)})` : ""}</div>`)
            .join("")
        : "<div>No intervention points</div>";
      const criteria = a.criteria ? `<div><b>Criteria:</b> ${escapeHtml(a.criteria)}</div>` : "";
      const reference = a.reference ? `<div class="muted">Ref: ${escapeHtml(a.reference)}</div>` : "";
      const evidence = a.recordNumber
        ? `<div><b>${recordRef(a.recordNumber, a.reportUrl)}</b>${a.attempt ? ` (Attempt ${escapeHtml(a.attempt)})` : ""}</div><div>Result: ${escapeHtml(sentenceCase(a.result) || "none")}</div>${a.earlierFailedCount ? `<div>${a.earlierFailedCount} earlier failed attempt${a.earlierFailedCount === 1 ? "" : "s"}, see Appendix</div>` : ""}<div>${fmtDate(a.inspectionDate)}${a.inspector ? ` · ${escapeHtml(a.inspector)}` : ""}</div><div>${a.irnNumber ? `Release note ${escapeHtml(a.irnNumber)}` : "Release note not issued"}</div>`
        : "<div>No inspection record</div>";
      return [`<b>${escapeHtml(a.itemNumber)}</b> ${escapeHtml(a.activity)}${reference}`, `${intervention}${criteria}`, `${evidence}<div>${stateBadge(a.state)}</div>`];
    });
    return page(
      itpSectionIds[i],
      "Part C: records",
      "Inspection and testing records",
      "Approved ITP activities are the source of expected evidence. Actual observations, results and releases are shown beside each activity.",
      `
      <table class="kv"><tbody>
        <tr><th>ITP</th><td>${escapeHtml(itp.itpNumber)}, Rev ${itp.revision}</td></tr>
        <tr><th>Title</th><td>${escapeHtml(itp.title)}</td></tr>
        <tr><th>Phase</th><td>${escapeHtml(sentenceCase(itp.phase))}</td></tr>
        <tr><th>Status</th><td>${escapeHtml(sentenceCase(itp.status))}</td></tr>
        ${itp.standard ? `<tr><th>Standard</th><td>${escapeHtml(itp.standard)}</td></tr>` : ""}
      </tbody></table>
      ${rows.length > 0 ? table(["ITP point", "Intervention and criteria", "Evidence or result"], rows, ["33%", "37%", "30%"]) : "<p>This ITP has no activities.</p>"}
      ${sectionNotes("Approved ITP, inspection requests, hold and witness releases, measurements, test equipment calibration and release notes.", "A missed hold point requires disposition. Notification, attendance and any authorized waiver are recorded separately.")}
      <h3>Approval of this ITP</h3>
      ${signatureGrid([
        { role: "Prepared by", name: itp.preparedBy, recorded: itp.preparedBy ? "Prepared electronically in QMP Inspect" : null },
        { role: "Reviewed by", name: itp.reviewedBy, recorded: itp.reviewedBy ? "Reviewed electronically in QMP Inspect" : "Pending", tone: itp.reviewedBy ? "ok" : "warn", date: itp.reviewedAt },
        { role: "Approved by", name: itp.approvedBy, recorded: itp.approvedBy ? "Approved electronically in QMP Inspect" : "Pending", tone: itp.approvedBy ? "ok" : "warn", date: itp.approvedAt },
      ])}`
    );
  });

  const earlierAttempts = data.earlierAttempts ?? [];
  const attemptsAppendix =
    earlierAttempts.length > 0
      ? page(
          "attempts",
          "Appendix",
          "Earlier failed inspection attempts",
          "Failed attempts stay on record and filed in the Document Vault; the register above presents the final passing attempt of each activity.",
          table(
            ["ITP / point", "Attempt", "Record", "Date", "Field Engineer", "Result", "Superseded by"],
            earlierAttempts.map((e) => [
              `${escapeHtml(e.itpNumber)} / ${escapeHtml(e.itemNumber)} ${escapeHtml(e.activity)}`,
              escapeHtml(e.attempt),
              recordRef(e.recordNumber, e.reportUrl),
              fmtDate(e.inspectionDate),
              cell(e.inspector),
              escapeHtml(sentenceCase(e.result)),
              e.supersededByRecordNumber ? escapeHtml(e.supersededByRecordNumber) : "Not yet passed",
            ]),
            ["24%", "8%", "17%", "11%", "14%", "8%", "18%"]
          ),
          true
        )
      : "";

  const registerPage = (
    id: string,
    title: string,
    intro: string,
    headers: string[],
    rows: string[][],
    emptyText: string,
    evidence: string,
    check: string,
    tableHtml?: string
  ) =>
    page(
      id,
      "Part C: records",
      title,
      intro,
      `${tableHtml ?? (rows.length > 0 ? table(headers, rows) : `<p class="empty">${escapeHtml(emptyText)}</p>`)}
      ${sectionNotes(evidence, check)}`,
      true
    );

  const materials = registerPage(
    "materials",
    "Materials and traceability",
    "Connect incoming material identity and certification to the installed component. Preserve traceability through cutting, assembly, substitution and repair.",
    ["Material", "Supplier / qty", "Heat / batch", "PO", "Certificate", "Approval", "Receipt / released"],
    data.materials.map((m) => [
      escapeHtml(m.description),
      `${cell(m.supplier)}${m.quantity ? ` / ${escapeHtml(m.quantity)}` : ""}`,
      `${cell(m.heat)}${m.batch ? ` / ${escapeHtml(m.batch)}` : ""}`,
      cell(m.po),
      cell(m.certificate),
      escapeHtml(m.approval),
      `${escapeHtml(sentenceCase(m.receipt))}${m.releasedAt ? `<br /><small>${fmtDmy(m.releasedAt)}</small>` : ""}`,
    ]),
    "No materials recorded in the project material register.",
    "MTC/MTR or material certificate, receiving inspection, heat/lot transfer record, PMI and substitutions.",
    "Check certificate authenticity, material identity and traceability continuity. Only materials approved (A/B) and released count as complete."
  );

  const welding = registerPage(
    "welding",
    "Welding and joining records",
    "Track procedure qualification and personnel qualification for the joints made on this project.",
    ["Welder / operator", "WPS", "Qualified range", "Expiry", "Status"],
    data.welders.map((w) => [escapeHtml(w.welder), escapeHtml(w.wps), cell(w.ranges), fmtDmy(w.expiry), escapeHtml(w.status)]),
    "No welder qualifications recorded in the project register.",
    "Approved WPS/PQR, welder/operator qualifications and continuity, weld map/log, consumable certificates, repair records and linked NDT.",
    "Confirm qualification coverage for the actual work at the work date. Possession of a WPS is not proof that each joint followed it."
  );

  const calibration = registerPage(
    "calibration",
    "Calibration and regulated certificates",
    "Calibration status of the instruments used on this project, checked against their due dates.",
    ["Instrument", "Certificate", "Calibrated", "Due", "Status"],
    data.calibrations.map((c) => [escapeHtml(c.instrument), escapeHtml(c.certNumber), fmtDmy(c.calDate), fmtDmy(c.dueDate), escapeHtml(c.status)]),
    "No calibration certificates recorded in the project register.",
    "Original calibration certificates, traceability to national standards and the instrument-to-activity mapping.",
    "Check calibration at the date of use. An expired instrument requires impact assessment and retest before the activity is satisfied."
  );

  const personnel = registerPage(
    "personnel",
    "Personnel certifications",
    "Personal certifications held by people working on this project, checked against their expiry dates.",
    ["Name", "Certification", "Certificate no.", "Expiry", "Status"],
    (data.personnel ?? []).map((p) => [escapeHtml(p.name), escapeHtml(p.certification), cell(p.certNumber), fmtDmy(p.expiry), escapeHtml(p.status)]),
    "No personnel certifications recorded in the project register.",
    "Copies of personal certificates (for example NDT, welding, electrical) and employer verification of scope.",
    "Confirm each certificate was valid on the date the person performed the work."
  );

  const standalone = registerPage(
    "standalone",
    "Standalone inspections and FAT",
    "Factory acceptance tests, pre-shipment and other standalone inspections for this project, with their conclusion and clearance.",
    ["Assignment", "Type", "Equipment / serial", "Date", "Conclusion", "Clearance"],
    (data.standalone ?? []).map((s) => [escapeHtml(s.number), escapeHtml(sentenceCase(s.type)), escapeHtml(s.equipment), fmtDmy(s.date), escapeHtml(sentenceCase(s.conclusion)), escapeHtml(s.clearance)]),
    "No standalone inspections or FAT assignments on this project.",
    "Signed FAT / inspection report, measurements, photos and any clearance record.",
    "A conditional pass counts as complete only once clearance has been issued."
  );

  const ncrDetailLine = (n: DataBookPdfNcr): string => {
    const lines: [string, string | null | undefined][] = [
      ["Root cause", n.rootCause],
      ["Corrective action", n.correctiveAction],
      ["Preventive action", n.preventiveAction],
      ["Verification", n.verificationNotes],
      ["Closed by", n.closedByName],
    ];
    const filled = lines.filter(([, v]) => v && v.trim());
    const files = n.evidenceCount ?? 0;
    return [
      ...(filled.length ? filled.map(([l, v]) => `<div><b>${l}:</b> ${escapeHtml(v as string)}</div>`) : ["<div>No close-out details recorded.</div>"]),
      `<div><b>Evidence:</b> ${files} file${files === 1 ? "" : "s"}</div>`,
    ].join("");
  };
  const ncrHeaders = ["NCR", "Description", "Severity", "Status", "Closed"];
  const ncrTableHtml = `<table class="grid plain"><thead><tr>${ncrHeaders.map((h, i) => `<th style="width:${["20%", "44%", "13%", "11%", "12%"][i]}">${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${data.ncrs
    .map(
      (n) =>
        `<tr style="break-after:avoid"><td><b>${escapeHtml(n.number)}</b></td><td>${escapeHtml(n.description)}</td><td>${escapeHtml(severityLabel(n.severity))}</td><td>${escapeHtml(sentenceCase(n.status))}</td><td>${fmtDate(n.closedAt)}</td></tr><tr style="page-break-inside:avoid"><td colspan="5" class="detail">${ncrDetailLine(n)}</td></tr>`
    )
    .join("")}</tbody></table>`;
  const ncrs = registerPage(
    "ncrs",
    "Nonconformances, deviations and exceptions",
    "Every nonconformance raised on the project with its disposition. A book cannot be final while an NCR remains open.",
    ncrHeaders,
    [],
    "No nonconformances raised on this project.",
    "NCR forms with root cause, corrective action, verification notes and closure evidence.",
    "A blocking NCR prevents release regardless of the completion percentage.",
    data.ncrs.length > 0 ? ncrTableHtml : undefined
  );


  const punchHeaders = ["Priority", "Item", "Responsible", "Status", "Due", "Closed"];
  const punchTableHtml = `<table class="grid plain"><thead><tr>${punchHeaders.map((h, i) => `<th style="width:${["9%", "41%", "20%", "8%", "11%", "11%"][i]}">${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${data.punchItems
    .map(
      (p) =>
        `<tr style="break-after:avoid"><td><b>${cell(p.priority)}</b></td><td>${escapeHtml(p.description)}</td><td>${cell(p.responsibleParty)}</td><td>${escapeHtml(sentenceCase(p.status))}</td><td>${fmtDate(p.dueDate)}</td><td>${fmtDate(p.closedAt)}</td></tr><tr><td colspan="6" class="detail">${[
          p.source ? `<div><b>Source:</b> ${escapeHtml(sentenceCase(p.source))}</div>` : "",
          p.location ? `<div><b>Location:</b> ${escapeHtml(p.location)}</div>` : "",
          `<div><b>Closing evidence:</b> ${cell(p.closingEvidence)}</div>`,
          `<div><b>Verification:</b> ${cell(p.verificationNotes)}${p.verifiedBy ? ` (${escapeHtml(p.verifiedBy)})` : ""}</div>`,
        ].join("")}</td></tr>`
    )
    .join("")}</tbody></table>`;
  const punch = registerPage(
    "punch",
    "Mechanical completion and punch list",
    "Open punch-list items are completion exceptions; they must be verified closed or carried as listed conditions.",
    punchHeaders,
    [],
    "No punch-list items on this project.",
    "Resolver's closing evidence and the verifier's closure record for every item.",
    `${data.openPunchItems} open item${data.openPunchItems === 1 ? "" : "s"} at generation; ${data.punchItems.filter((p) => p.status !== "closed").length} not yet verified closed.`,
    data.punchItems.length > 0 ? punchTableHtml : undefined
  );

  // ── Part D — release controls ───────────────────────────────────────────────────────────────
  const overrideCategories = data.overrideCategories ?? [];
  const conditionalItemsHtml =
    data.isConditional || data.overrideReason || overrideCategories.length > 0
      ? `<h3>Outstanding conditions by category</h3>${
          overrideCategories.length > 0
            ? table(
                ["Category", "Outstanding", "Items"],
                overrideCategories.map((c) => [
                  escapeHtml(c.label),
                  String(c.count),
                  c.items.length > 0 ? c.items.map((i) => `<div>${escapeHtml(i)}</div>`).join("") : "&mdash;",
                ]),
                ["28%", "12%", "60%"]
              )
            : "<p>No itemised conditions were recorded with this handover.</p>"
        }`
      : "";
  const readiness = page(
    "readiness",
    "Part D: release controls",
    "Readiness calculations and hard gates",
    "Completeness and readiness are shown together. A high percentage never hides an open exception.",
    `
    ${resultPanel(data.isReady ? "ok" : "bad", data.isReady ? "READY FOR HANDOVER" : "NOT READY", "Based on the categories below. A category with nothing to provide does not count against readiness.", [
      ["Completion", `${data.overallPercentage}%`],
      ["Open punch items", data.openPunchItems],
    ])}
    ${table(
      ["Category", "Provided / Required", "Complete"],
      data.categories.map((c) => [escapeHtml(c.label), `${c.ready} / ${c.total}`, c.total === 0 ? '<span class="muted">None required</span>' : `<span class="${c.percentage === 100 ? "ok" : c.percentage === 0 ? "bad" : "warn"}">${c.percentage}%</span>`]),
      ["60%", "22%", "18%"]
    )}
    <h3>Breakdown by service / discipline</h3>
    ${
      data.disciplineBreakdown.length > 0
        ? table(
            ["Discipline", "ITPs", "NCRs", "First-time pass rate"],
            data.disciplineBreakdown.map((r) => [
              `${escapeHtml(r.disciplineName)} <small>${escapeHtml(r.disciplineCode)}</small>`,
              String(r.itpCount),
              String(r.ncrCount),
              r.firstTimePassRate === null ? "&mdash;" : `${r.firstTimePassRate}% <small>(${r.firstTimePasses}/${r.firstAttempts})</small>`,
            ])
          )
        : "<p>No ITP activities on this project are tagged with a discipline yet.</p>"
    }
    ${data.overrideReason ? `<h3>Conditional handover</h3><p>${escapeHtml(data.overrideReason)}</p>` : ""}
    ${conditionalItemsHtml}
    <p class="small">Applicable count = expected records. Accepted completeness = accepted ÷ applicable. A missing record is never removed from the denominator.</p>`
  );

  const openNcrCount = data.ncrs.filter((n) => n.status !== "closed" && n.severity !== "observation").length;
  const openObservationCount = data.ncrs.filter((n) => n.status !== "closed" && n.severity === "observation").length;
  const notAccepted = planned - accepted;
  // The statement below must never read as made while the book is unissued or not ready.
  const certificationNote =
    data.status === "issued" ? "" : `<div class="alert">Not certified. This book has not been issued${data.isReady ? "" : " and is not ready"}; the statement below takes effect only when it is issued and signed.</div>`;
  const certRows: string[][] = [
    ["Book", `${escapeHtml(data.bookNumber)}, ${escapeHtml(projectLabel)}`],
    ["Applicable records", `${planned}`],
    ["Accepted records", `${accepted} of ${planned} (${pct(accepted, planned)})`],
    ["Unresolved deliverables", `${inReview} in review; ${rejected} rejected; ${missing} missing; ${draft} draft`],
    ["Open exceptions", `${data.punchItems.filter((p) => p.status !== "closed").length} punch item${data.punchItems.filter((p) => p.status !== "closed").length === 1 ? "" : "s"} not verified closed; ${openNcrCount} open NCR${openNcrCount === 1 ? "" : "s"}${openObservationCount ? `; ${openObservationCount} open observation${openObservationCount === 1 ? "" : "s"}` : ""}`],
    ["Final issue decision", data.status === "issued" ? (data.isConditional ? "Issued conditionally, with the listed items open" : "Ready, issued") : data.isReady ? "Ready, awaiting issue" : "Not ready, certificate unsigned"],
  ];
  const certification = page(
    "certification",
    "Part D: release controls",
    "Final completeness certification",
    "This certification is a form generated after rule checks and attested only by authorized reviewers against the same frozen issue.",
    `
    ${table(["Certification", "Outcome"], certRows, ["32%", "68%"])}
    <h3>Certification statement</h3>
    ${certificationNote}
    <p>We confirm that the records listed in the identified issue manifest have been checked against the approved requirements baseline; applicable requirements are satisfied by the accepted current evidence; required approvals are recorded; and no unresolved item prohibits this release${data.isConditional ? ", apart from the open conditions listed in this book" : ""}.${notAccepted > 0 ? ` <b>Exception: ${notAccepted} of the ${planned} listed activities ${notAccepted === 1 ? "has" : "have"} no accepted inspection record in this issue and ${notAccepted === 1 ? "is" : "are"} not covered by this statement.</b>` : ""} This statement applies only to the named scope and frozen issue.</p>
    <h3>Attestation</h3>
    ${signatureGrid([
      { role: "Compiled by", name: data.compiledBy, recorded: data.compiledBy && data.compiledAt ? "Compiled electronically in QMP Inspect" : null, date: data.compiledAt },
      { role: "QA verified by", recorded: "No separate QA verification recorded; sign here if the contract requires one", tone: "muted" },
      data.status === "issued"
        ? { role: "Release approved by", name: data.issuedByName ?? data.overrideBy, recorded: data.issuedByName || data.overrideBy ? "Issued electronically in QMP Inspect" : null, date: data.issuedDate ?? data.compiledAt }
        : { role: "Release approved by", recorded: "Pending issue", tone: "warn" },
    ])}
    <p class="small" style="margin-top:6px">The software supplies calculations and evidence links. Only an authorized person can make an attestation.</p>`
  );

  const acceptance = page(
    "acceptance",
    "Part D: release controls",
    "Final acceptance and handover record",
    "Record the receiving party's decision for a defined scope and issue. Acceptance conditions and contract consequences must be explicit.",
    `
    ${table(
      ["Handover", "Entry"],
      [
        ["Data book", `${escapeHtml(data.bookNumber)} ${bookRevLabel(data)}, ${escapeHtml(issuePurpose(data))} issue`],
        ["Project", escapeHtml(projectLabel)],
        ["Scope", `${data.itps.length} ITP${data.itps.length === 1 ? "" : "s"}, ${planned} records`],
        ["Decision", data.status === "issued" ? (data.isConditional ? "Issued as a conditional handover; client acceptance of the conditions pending" : "Issued to the client for acceptance") : "Not requested; the book has not been issued"],
        ["Conditions", data.overrideReason ? escapeHtml(data.overrideReason) : "None recorded"],
        ["Handover certificate", data.handoverCertificate.ready > 0 ? "Issued" : "Not issued"],
      ],
      ["30%", "70%"]
    )}
    <p>${data.isConditional ? "Issued with the listed conditions open." : data.isReady ? "All gating categories complete." : "Not ready: no acceptance signature is valid or supplied."} Conditional acceptance is not final completion.</p>
    <h3>Handover and acceptance</h3>
    ${signatureGrid([
      data.status === "issued"
        ? { role: "Handed over by", organisation: "JAGS Assurance", name: data.issuedByName, recorded: "Issued electronically in QMP Inspect", date: data.issuedDate }
        : { role: "Handed over by", organisation: "JAGS Assurance", recorded: "Pending issue", tone: "warn" },
      { role: "Accepted for the client", organisation: data.organizationName, recorded: data.status === "issued" ? "See the handover certificate" : "Pending issue", tone: data.status === "issued" ? "muted" : "warn" },
    ])}`
  );

  const manifestRows = allActivities.map(({ itp, a }, i) => [
    `R${String(i + 1).padStart(2, "0")}`,
    a.recordNumber ? recordRef(a.recordNumber, a.reportUrl) : `${escapeHtml(itp.itpNumber)} / ${escapeHtml(a.itemNumber)}`,
    `${escapeHtml(itp.itpNumber)} Rev ${itp.revision}`,
    a.attempt ? escapeHtml(a.attempt) : "&mdash;",
    stateBadge(a.state),
    a.state === "Accepted" || a.state === "Accepted with comments" ? "Yes" : "No",
    String(formPageOf(data.itps.indexOf(itp))),
  ]);
  const manifest = page(
    "manifest",
    "Part D: release controls",
    "Issue manifest and transmittal",
    "Freeze each issued version with a manifest and transmittal. Pagination belongs to this export; it does not change a record's own identity.",
    `
    ${table(
      ["Transmittal", "Entry"],
      [
        ["Issue reference", escapeHtml(data.bookNumber) + " " + bookRevLabel(data)],
        ["Issue purpose", escapeHtml(issuePurpose(data))],
        ["Issue date", issueDate],
        ["Recipients", data.parties.map((p) => `${escapeHtml(p.name)} (${escapeHtml(partyLabel(p.partyType))})`).join("; ") || "&mdash;"],
        ["Volume", "1 of 1"],
        ["Superseded issue", data.bookRevision && data.bookRevision > 0 ? `${formatBookRevision(data.bookRevision - 1)} of this book` : "None"],
        ["Access and retention", "Project distribution; retained under the agreed project retention policy"],
      ],
      ["30%", "70%"]
    )}
    <h3>Manifest of records</h3>
    ${manifestRows.length > 0 ? table(["Ref.", "Record", "ITP and revision", "Attempt", "State", "Accepted", "Page"], manifestRows, ["7%", "22%", "20%", "9%", "14%", "18%", "10%"]) : "<p>No records on this project.</p>"}
    <ul>
      <li>Each inspection report is filed in the Document Vault as its own controlled original. This book is a viewing copy and does not alter or re-sign those originals.</li>
      <li>Failed earlier attempts stay filed and are listed in the appendix; the register shows the final attempt of each activity.</li>
      ${notAccepted > 0 ? `<li>${notAccepted} listed activit${notAccepted === 1 ? "y has" : "ies have"} no accepted record in this issue. ${notAccepted === 1 ? "It stays listed and is" : "They stay listed and are"} never counted as accepted.</li>` : ""}
    </ul>`
  );

  return documentHtml({
    title: `${data.bookNumber} Project Data Book`,
    branding: data.branding,
    watermark: data.status === "issued" ? null : data.status === "compiled" ? "FOR REVIEW" : "DRAFT",
    css: BOOK_CSS,
    body: `
  ${cover}
  ${control}
  ${revision}
  ${contents}
  ${scope}
  ${applicability}
  ${schema}
  ${registerPages.join("")}
  ${itpPages.join("")}
  ${materials}
  ${welding}
  ${calibration}
  ${personnel}
  ${standalone}
  ${ncrs}
  ${punch}
  ${readiness}
  ${certification}
  ${acceptance}
  ${manifest}
  ${attemptsAppendix}`,
  });
}

/** Only what a book needs on top of the shared design: section starts, the cover, contents and two-line entries. */
const BOOK_CSS = `
  .page { break-before: page; position: relative; }
  .page:first-of-type { break-before: auto; }
  /* Short sections share a sheet: one that fits is never split, one that does not starts on a new page. */
  .page.follow { break-before: auto; break-inside: avoid; margin-top: 22px; }
  .part { font-size: 8.5px; font-weight: bold; color: var(--muted); }
  h1 { font-size: 17px; line-height: 1.25; margin: 2px 0 6px 0; padding-bottom: 5px; border-bottom: 1px solid var(--heading); color: var(--heading); break-after: avoid; }
  .lead { margin-bottom: 10px; }
  .empty { padding: 8px 10px; border: 1px solid var(--line); }
  ul { margin: 6px 0 10px 16px; padding: 0; }
  li { margin-bottom: 3px; }
  table.grid td div + div { margin-top: 2px; }
  table.grid.plain tbody tr:nth-child(even) { background: #fff; }
  table.grid.plain td.detail { background: var(--tint); font-size: 9px; }
  .cover-head { padding: 26px 0 22px 0; margin-bottom: 16px; text-align: center; border-bottom: 2px solid var(--accent); }
  .cover-logos { display: flex; justify-content: center; align-items: center; gap: 36px; margin-bottom: 34px; }
  .cover-logos img { max-height: 74px; max-width: 220px; object-fit: contain; }
  .cover-client { font-size: 13px; font-weight: bold; }
  h1.cover-title { font-size: 32px; margin: 8px 0; padding: 0; border: 0; }
  .cover-project { font-size: 14px; }
  .cover-issue { margin-top: 12px; font-size: 11px; color: var(--muted); }
  .cover .note, .cover p.note { font-weight: bold; }
  ol.toc { list-style: none; margin: 0 0 10px 0; padding: 0; }
  ol.toc a { display: flex; align-items: baseline; gap: 6px; padding: 5px 0; color: var(--ink); text-decoration: none; }
  ol.toc a i { flex: 1; border-bottom: 1px dotted #9d958d; transform: translateY(-3px); }
  ol.toc a b { min-width: 18px; text-align: right; }
  .mk { position: absolute; font-family: "Courier New", monospace; font-variant-ligatures: none; font-size: 1px; line-height: 1px; color: #fff; }
`;
