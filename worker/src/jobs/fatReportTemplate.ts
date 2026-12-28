import {
  cell,
  docDate,
  docDateTime,
  documentHtml,
  esc,
  formatLocation,
  gridTable,
  kvTable,
  photoGrid,
  resultPanel,
  section,
  sentenceCase,
  signatureGrid,
  type DocumentIdentity,
  type SignatureCard,
} from "./documentDesign";
// The printable HTML for a standalone / Factory Acceptance Test report. The look comes from documentDesign.ts;
// this module only supplies the content.

export interface FatReportMeasurement {
  description: string;
  nominalValue: string | null;
  tolerance: string | null;
  actualValue: string | null;
  unit: string | null;
  result: "pass" | "fail" | null;
}

export interface FatReportPhoto {
  caption: string | null;
  dataUri: string;
}

export interface FatReportPunchItem {
  description: string;
  status: "open" | "closed";
}

export interface FatReportSignature {
  role: string;
  signatoryName: string;
  /** Already a data: URL PNG — captured straight off a canvas at signing time, no fetch needed. */
  signatureDataUri: string;
  signedAt: string;
}

export interface FatReportData {
  /** Organisation brand colours (co-branded / white-label only) — see orgBranding.ts. */
  branding?: {
    engagementMode?: "jags_led" | "co_branded" | "white_label";
    logoUrl?: string | null;
    brandPrimaryColor?: string | null;
    brandAccentColor?: string | null;
  };
  /** Vault revision this render will be filed as, so the printed REV matches the vault. */
  revision?: string | null;
  assignmentNumber: string;
  assignmentType: string;
  equipmentDescription: string;
  manufacturer: string | null;
  model: string | null;
  serialTag: string | null;
  location: string | null;
  standardReference: string | null;
  assignmentDate: string | null;
  conclusion: "pass" | "conditional_pass" | "fail" | null;
  notes: string | null;
  /** Human-approved AI-drafted (or hand-written) conclusion text, saved via saveFatNarrativeAction. */
  narrative: string | null;
  organizationName: string;
  projectName: string;
  measurements: FatReportMeasurement[];
  photos: FatReportPhoto[];
  punchItems: FatReportPunchItem[];
  signatures: FatReportSignature[];
  /** Project parties (name + party_type) used to build the approval boxes. */
  parties?: { name: string; partyType: string }[];
  generatedAt: Date;
  /** Assignment lifecycle state - anything but 'completed' is rendered with a DRAFT watermark. */
  status: "draft" | "conditional_open" | "completed";
  clearance: { number: string | null; notes: string | null; clearedAt: string; clearedBy: string | null } | null;
}

const ASSIGNMENT_TYPE_LABEL: Record<string, string> = {
  fat: "Factory Acceptance Test",
  witness_inspection: "Witness Inspection",
  specific_test: "Specific Test",
  pre_shipment: "Pre-Shipment Inspection",
};

/** Maps recorded signatures onto the project's party boxes by role text; the rest keep their own role. */
function signatureCards(data: FatReportData): SignatureCard[] {
  const BOXES: { type: string; label: string; re: RegExp }[] = [
    { type: "client", label: "Client representative", re: /client|owner/i },
    { type: "main_contractor", label: "Main contractor", re: /main\s*contractor|\bepc\b/i },
    { type: "subcontractor", label: "Subcontractor", re: /sub\s*-?\s*contractor|vendor|supplier|manufacturer/i },
    { type: "tpi_lab", label: "TPI / Lab", re: /tpi|third\s*party|\blab/i },
  ];
  const remaining = [...data.signatures];
  const take = (re: RegExp): FatReportSignature | null => {
    const i = remaining.findIndex((s) => re.test(s.role));
    return i >= 0 ? remaining.splice(i, 1)[0] : null;
  };
  const card = (role: string, organisation: string | null, sig: FatReportSignature | null): SignatureCard => ({
    role,
    organisation,
    name: sig?.signatoryName,
    signature: sig?.signatureDataUri,
    recorded: sig ? null : "No signature recorded",
    tone: "warn",
    date: sig?.signedAt,
  });
  const cards = [card("JAGS field engineer", "JAGS Assurance", take(/jags|inspector/i))];
  for (const box of BOXES) {
    const orgs = (data.parties ?? []).filter((p) => p.partyType === box.type).map((p) => p.name);
    const sig = take(box.re);
    if (orgs.length || sig) cards.push(card(box.label, orgs.join(", ") || null, sig));
  }
  return [...cards, ...remaining.map((s) => card(s.role, "Additional witness", s))];
}

function renderOutcome(data: FatReportData): string {
  const open = data.punchItems.filter((p) => p.status !== "closed").length;
  const failed = data.measurements.filter((m) => m.result === "fail").length;
  const stats: [string, number][] = [
    ["Measurements", data.measurements.length],
    ["Out of tolerance", failed],
    ["Open punch items", open],
  ];
  if (data.conclusion === "pass") return resultPanel("ok", "PASS", "The equipment met the stated acceptance criteria.", stats);
  if (data.conclusion === "fail") return resultPanel("bad", "FAIL", "The equipment did not meet the stated acceptance criteria.", stats);
  if (data.conclusion === "conditional_pass") return resultPanel("warn", "CONDITIONAL PASS", "Accepted subject to close-out of the punch list.", stats);
  return resultPanel("warn", "IN PROGRESS", "No conclusion has been recorded yet.", stats);
}

function renderClearance(data: FatReportData): string {
  if (data.clearance) {
    return section(
      "Clearance",
      kvTable([
        ["Clearance number", data.clearance.number],
        ["Cleared by", data.clearance.clearedBy],
        ["Cleared", docDateTime(data.clearance.clearedAt)],
        ["Notes", data.clearance.notes],
      ])
    );
  }
  return data.status === "conditional_open"
    ? section("Clearance", '<p class="note"><b>Pending.</b> Clearance has not been issued. Outstanding punch items must be closed first.</p>')
    : "";
}

export function fatReportTitle(assignmentType: string): string {
  return `${ASSIGNMENT_TYPE_LABEL[assignmentType] ?? sentenceCase(assignmentType)} Report`;
}

export function fatReportIdentity(data: FatReportData): DocumentIdentity {
  return {
    documentType: fatReportTitle(data.assignmentType),
    subject: [data.organizationName, data.projectName].filter(Boolean).join(" · "),
    docNo: data.assignmentNumber,
    revision: data.revision ?? "0",
    dateLabel: "Inspected",
    date: docDate(data.assignmentDate ?? data.generatedAt),
    status: data.status === "completed" ? "Final" : data.status === "draft" ? "Draft" : "Not cleared",
    organizationName: data.organizationName,
    branding: data.branding,
    generatedAt: data.generatedAt,
  };
}

export function buildFatReportHtml(data: FatReportData): string {
  return documentHtml({
    title: `${data.assignmentNumber} ${fatReportTitle(data.assignmentType)}`,
    branding: data.branding,
    watermark: data.status === "completed" ? null : data.status === "draft" ? "DRAFT" : "NOT CLEARED",
    body: `
  ${renderOutcome(data)}
  ${section(
    "Equipment and inspection details",
    kvTable([
      ["Client", data.organizationName],
      ["Project", data.projectName],
      ["Equipment", data.equipmentDescription],
      ["Manufacturer / model", [data.manufacturer, data.model].filter(Boolean).join(" / ") || null],
      ["Serial / tag", data.serialTag],
      ["Location", formatLocation(data.location)],
      ["Standard / specification", data.standardReference],
    ])
  )}
  ${data.narrative ? section("Summary", `<p class="note">${esc(data.narrative)}</p>`) : ""}
  ${
    data.measurements.length
      ? section(
          "Measurements and test data",
          gridTable(
            ["Parameter", "Nominal", "Tolerance", "Actual", "Unit", "Result"],
            data.measurements.map((m) => [
              cell(m.description),
              cell(m.nominalValue),
              cell(m.tolerance),
              cell(m.actualValue),
              cell(m.unit),
              m.result ? `<span class="${m.result === "pass" ? "ok" : "bad"}">${esc(m.result.toUpperCase())}</span>` : "&mdash;",
            ]),
            ["34%", "14%", "14%", "14%", "11%", "13%"]
          )
        )
      : ""
  }
  ${
    data.punchItems.length
      ? section(
          "Punch list",
          gridTable(
            ["Item", "Status"],
            data.punchItems.map((p) => [cell(p.description), `<span class="${p.status === "closed" ? "ok" : "warn"}">${esc(sentenceCase(p.status))}</span>`]),
            ["82%", "18%"]
          )
        )
      : ""
  }
  ${data.photos.length ? section("Evidence photos", photoGrid(data.photos)) : ""}
  ${data.notes ? section("Notes", `<p class="note">${esc(data.notes)}</p>`) : ""}
  <div class="keep">
  ${renderClearance(data)}
  ${section("Approvals and signatures", signatureGrid(signatureCards(data)), "sig-section")}
  </div>`,
  });
}
