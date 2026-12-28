// Renders the printable HTML for an ITP (Inspection & Test Plan) — the controlled document JAGS
// issues to a project, prepared/reviewed/approved by JAGS staff then accepted by the client
// (Reqs R66-R81). Puppeteer renders this to landscape A4 PDF in renderItpPdf.ts; this module only
// builds the markup, so it can be eyeballed/tested without a browser.

import { RECORDED_SIGN_OFF, cell, docDate, documentHtml, esc, kvTable, sentenceCase, section as docSection, signatureGrid, type DocumentIdentity, type SignatureCard } from "./documentDesign";
export interface ItpTemplateParty {
  id: string;
  name: string;
  partyType: string;
}

// The raw party_type enum ("main_contractor", "tpi_lab") rendered as-is with CSS text-transform:
// capitalize used to produce "Main_contractor" / "Tpi_lab" — capitalize only affects the first
// letter of a whitespace-delimited word, and an underscore isn't a word boundary. Same label set as
// ROLE_LABEL in apps/web/app/inspect/external-party-dashboard.tsx, kept in sync by hand since the
// worker and web app don't share a lib.
const PARTY_TYPE_LABEL: Record<string, string> = {
  client: "Client",
  subcontractor: "Subcontractor",
  main_contractor: "Main Contractor",
  tpi_lab: "TPI / Lab",
  vendor: "Vendor",
  jags: "JAGS",
};

function partyTypeLabel(partyType: string): string {
  return PARTY_TYPE_LABEL[partyType] ?? partyType;
}

export interface ItpTemplateIntervention {
  itpItemId: string;
  projectPartyId: string;
  code: string;
}

/**
 * This ITP's organisation's configured intervention levels, in sort_order (supabase/migrations/
 * 20260917090000_configurable_intervention_levels.sql) — replaces the old hardcoded H/W/R/S legend
 * and per-code CSS classes, so a custom level (e.g. "Client QA Review") gets its own legend entry
 * and its own distinct swatch color in the rendered PDF, not just the picker/grid in the web app.
 */
export interface ItpTemplateLevelType {
  code: string;
  label: string;
  sortOrder: number;
  /** Whether this level blocks progress outright (Hold-equivalent) — drives the tinted cell
   *  background in the per-party grid below, matching apps/web/app/inspect/itps/[id]/
   *  activity-signoff-grid.tsx's cellToneClass. */
  isBlocking: boolean;
}

/**
 * Whether the party holding this intervention has actually acted on it yet — separate from the
 * intervention code itself (which only ever says who holds what, never whether it happened). Without
 * this, a freshly-approved ITP and a fully-executed one render an identical-looking grid.
 */
export type ItpTemplateSignoffStatus = "pending" | "notified" | "signed_off" | "proceeded_no_response";

export interface ItpTemplateSignoffCell {
  itpItemId: string;
  projectPartyId: string;
  status: ItpTemplateSignoffStatus;
}

export interface ItpTemplateItem {
  id: string;
  itemNumber: string;
  activity: string;
  referenceSpec: string | null;
  acceptanceCriteria: string | null;
  method: string | null;
  frequency: string | null;
  evidenceType: 1 | 2 | 3;
}

export interface ItpTemplateSection {
  id: string;
  sectionNumber: number;
  title: string;
  items: ItpTemplateItem[];
}

export interface ItpTemplateSignoff {
  label: string;
  name: string | null;
  date: string | null;
  /** True when a JAGS Admin accepted for the client. */
  onBehalf?: boolean;
}

export interface ItpTemplateData {
  itpNumber: string;
  title: string;
  scope: string | null;
  applicableStandard: string | null;
  revision: number;
  status: string;
  organizationName: string;
  projectName: string;
  projectNumber: string;
  /** This ITP's discipline, derived from its items' discipline_id (master_disciplines.name).
   *  "Multi-discipline" when items span more than one, null when there are no items or none set. */
  discipline?: string | null;
  /** The source specification document this ITP's items were written against, when the ITP's items
   *  reliably agree on one (see renderItpPdf.ts) — there's no dedicated column for this, so it's
   *  best-effort and frequently null. */
  sourceSpec?: string | null;
  parties: ItpTemplateParty[];
  sections: ItpTemplateSection[];
  interventions: ItpTemplateIntervention[];
  signoffStatuses: ItpTemplateSignoffCell[];
  signoffs: ItpTemplateSignoff[];
  levelTypes: ItpTemplateLevelType[];
  /** Prominent notice under the title when this PDF is NOT a controlled, approved copy (draft, under review, returned, or a revision awaiting approval). */
  statusNote?: string | null;
  generatedAt: Date;
  /**
   * Drives the letterhead/footer per the organisation's engagement_mode (Reqs R113-R118) — see
   * orgBranding.ts. Optional/undefined renders exactly as jags_led (today's unchanged branding),
   * so every existing caller keeps working without a change.
   */
  branding?: ItpTemplateBranding;
}

export interface ItpTemplateBranding {
  engagementMode: "jags_led" | "co_branded" | "white_label";
  /** Signed URL for the client org's uploaded logo, or null when there's none to show. */
  logoUrl: string | null;
  brandPrimaryColor?: string | null;
  brandAccentColor?: string | null;
}

// Swatch/text colors assigned by POSITION in the organisation's own sorted level list, not by a
// fixed code — matches apps/web/lib/intervention-levels/types.ts's TONE_PALETTE reasoning (kept in
// sync by hand, same as PARTY_TYPE_LABEL above, since the worker and web app don't share a lib). The
// first four entries are the exact original H/W/R/S colors so every existing org's PDF renders
// pixel-identical to before this feature; a 5th+ custom level cycles through the rest of the palette.
const LEVEL_COLOR_PALETTE: { background: string; color: string }[] = [
  { background: "#E5555A", color: "#fff" }, // was .intervention-H
  { background: "#F5C518", color: "#1C1C1E" }, // was .intervention-W
  { background: "#4C7EA8", color: "#fff" }, // was .intervention-R
  { background: "#9AA0A6", color: "#fff" }, // was .intervention-S
  { background: "#6B8F71", color: "#fff" },
  { background: "#8B6BAF", color: "#fff" },
];

function colorForLevelIndex(index: number): { background: string; color: string } {
  return LEVEL_COLOR_PALETTE[index % LEVEL_COLOR_PALETTE.length];
}

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  under_review: "Under Review",
  approved: "Approved",
  client_accepted: "Client Accepted",
};

const SIGNOFF_STATUS_LABEL: Record<ItpTemplateSignoffStatus, string> = {
  pending: "Pending — not yet notified",
  notified: "Notified — awaiting sign-off",
  signed_off: "Signed off",
  proceeded_no_response: "Proceeded without response (notice period elapsed)",
};

// Appended to the intervention letter so a freshly-approved ITP and a fully-executed one don't
// render an identical grid: a tilde for in-progress (plain ASCII, safe in any font), nothing for
// not-yet-started (the letter alone already reads as "not started" without extra noise). Signed-off
// uses an inline SVG rather than a Unicode check mark (U+2713) — Puppeteer's default Arial/Helvetica
// fallback doesn't carry that glyph and silently renders it as a missing-character box instead.
const SIGNOFF_NOTIFIED_MARK = "~";
// Distinct from both marks above — this activity was never actually signed off, just timed out past
// its notice period (R66-R81's "proceed without response"), so it shouldn't look identical to a real
// checkmark or still read as merely "in progress" like the notified tilde.
const SIGNOFF_PROCEEDED_MARK = "››"; // "»" (double right-pointing angle quote), plain enough for the Arial/Helvetica fallback
const SIGNOFF_CHECK_SVG =
  '<svg class="signoff-check" viewBox="0 0 12 12" width="8" height="8"><polyline points="2,6.5 5,9.5 10,3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * One party's intervention token for one item — a colored chip carrying the level code, plus a
 * signoff-status mark (checkmark/tilde/none). The party itself is identified by the column header
 * (see renderSection's per-party <th>s), so the chip only needs to carry the level, not the party.
 */
function interventionToken(
  party: ItpTemplateParty,
  code: string,
  status: ItpTemplateSignoffStatus | undefined,
  levelIndexByCode: Map<string, number>,
  levelLabelByCode: Map<string, string>
): string {
  const effectiveStatus = status ?? "pending";
  const mark =
    effectiveStatus === "signed_off"
      ? SIGNOFF_CHECK_SVG
      : effectiveStatus === "notified"
        ? SIGNOFF_NOTIFIED_MARK
        : effectiveStatus === "proceeded_no_response"
          ? SIGNOFF_PROCEEDED_MARK
          : "";
  const label = levelLabelByCode.get(code) ?? code;
  const title = `${esc(party.name)} (${esc(partyTypeLabel(party.partyType))}) — ${esc(label)} — ${SIGNOFF_STATUS_LABEL[effectiveStatus]}`;
  const { background, color } = colorForLevelIndex(levelIndexByCode.get(code) ?? 0);
  return `<span class="iv-token signoff-${effectiveStatus}" style="background:${background};color:${color}" title="${title}">${esc(code)}${mark ? `<span class="signoff-mark">${mark}</span>` : ""}</span>`;
}

/**
 * One <td> per project party (matching apps/web/app/inspect/itps/[id]/activity-signoff-grid.tsx's
 * table layout — rows = activities, columns = parties, one column per project_party in the same
 * order the web grid uses). A party with no intervention on this item gets a plain, subdued em-dash
 * cell (not omitted — the column still exists, it's just empty for this row); a blocking level
 * (Hold-equivalent, per this org's own intervention_level_types.is_blocking) gets a tinted cell
 * background, same as cellToneClass on the web side.
 */
function partyInterventionCell(
  party: ItpTemplateParty,
  item: ItpTemplateItem,
  interventionByItem: Map<string, Map<string, string>>,
  statusByItem: Map<string, Map<string, ItpTemplateSignoffStatus>>,
  levelIndexByCode: Map<string, number>,
  levelLabelByCode: Map<string, string>,
  blockingCodes: Set<string>
): string {
  const code = interventionByItem.get(item.id)?.get(party.id);
  if (!code) return '<td class="party-cell intervention-none">&mdash;</td>';
  const status = statusByItem.get(item.id)?.get(party.id);
  const toneClass = blockingCodes.has(code) ? "party-cell-blocking" : "party-cell-set";
  const token = interventionToken(party, code, status, levelIndexByCode, levelLabelByCode);
  return `<td class="party-cell ${toneClass}">${token}</td>`;
}

/** Item/activity cell: item number and activity text combined per the client's sample format. */
function itemActivityCell(item: ItpTemplateItem): string {
  return `<td class="item-activity"><span class="item-number">${cell(item.itemNumber)}</span><div class="activity">${cell(item.activity)}</div></td>`;
}

/**
 * Acceptance/method cell: acceptance criteria on its own line, falling back to the literal
 * "PENDING INPUT" when unset — the client's sample explicitly shows a blocked/unconfigured
 * acceptance criterion this way rather than as a blank or em-dash cell — followed by a
 * "{method} / {frequency}" line built from whichever of the two is actually present.
 */
function acceptanceMethodCell(item: ItpTemplateItem): string {
  const hasAcceptance = Boolean(item.acceptanceCriteria && item.acceptanceCriteria.trim());
  const acceptanceHtml = hasAcceptance
    ? esc(item.acceptanceCriteria as string)
    : '<span class="pending-input">PENDING INPUT</span>';
  const methodFreqParts = [item.method, item.frequency].filter((v): v is string => Boolean(v && v.trim()));
  const methodFreqHtml = methodFreqParts.length > 0 ? `<div class="method-freq">${esc(methodFreqParts.join(" / "))}</div>` : "";
  return `<td><div class="acceptance">${acceptanceHtml}</div>${methodFreqHtml}</td>`;
}

function renderSection(
  section: ItpTemplateSection,
  parties: ItpTemplateParty[],
  interventions: ItpTemplateIntervention[],
  signoffStatuses: ItpTemplateSignoffCell[],
  levelIndexByCode: Map<string, number>,
  levelLabelByCode: Map<string, string>,
  blockingCodes: Set<string>
): string {
  const interventionByItem = new Map<string, Map<string, string>>();
  for (const iv of interventions) {
    if (!interventionByItem.has(iv.itpItemId)) interventionByItem.set(iv.itpItemId, new Map());
    interventionByItem.get(iv.itpItemId)!.set(iv.projectPartyId, iv.code);
  }

  const statusByItem = new Map<string, Map<string, ItpTemplateSignoffStatus>>();
  for (const s of signoffStatuses) {
    if (!statusByItem.has(s.itpItemId)) statusByItem.set(s.itpItemId, new Map());
    statusByItem.get(s.itpItemId)!.set(s.projectPartyId, s.status);
  }

  const partyHeaders = parties
    .map((party) => `<th class="party-header" title="${esc(party.name)}">${esc(party.name)}</th>`)
    .join("");

  const rows = section.items
    .map((item) => {
      const partyCells = parties
        .map((party) =>
          partyInterventionCell(party, item, interventionByItem, statusByItem, levelIndexByCode, levelLabelByCode, blockingCodes)
        )
        .join("");
      return `
        <tr>
          ${itemActivityCell(item)}
          <td>${cell(item.referenceSpec)}</td>
          ${acceptanceMethodCell(item)}
          ${partyCells}
        </tr>`;
    })
    .join("");

  return `
    <section class="section">
      <h2>Section ${section.sectionNumber}: ${esc(section.title)}</h2>
      <table class="grid itp-grid">
        <thead>
          <tr>
            <th style="width:24%">Item / activity</th>
            <th style="width:14%">Reference</th>
            <th>Acceptance criteria / method</th>
            ${partyHeaders}
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </section>`;
}

// Built from this ITP's ORGANISATION's own configured intervention levels (sort_order), not a
// hardcoded H/W/R/S list — so a custom 5th level an admin adds shows up in the legend too, with its
// own swatch color (see colorForLevelIndex).
function renderLegend(levelTypes: ItpTemplateLevelType[]): string {
  const items = levelTypes
    .map((lt, i) => {
      const { background } = colorForLevelIndex(i);
      return `<span class="legend-item"><span class="legend-swatch" style="background:${background}"></span>${esc(lt.code)} &ndash; ${esc(lt.label)}</span>`;
    })
    .join("");
  return `
    <div class="legend">
      ${items}
      <span class="legend-item legend-signoff">${SIGNOFF_CHECK_SVG} Signed off &nbsp;&nbsp; ${SIGNOFF_NOTIFIED_MARK} Notified, awaiting sign-off &nbsp;&nbsp; ${esc(SIGNOFF_PROCEEDED_MARK)} Proceeded without response &nbsp;&nbsp; (no mark) Not yet notified</span>
    </div>`;
}

const GRID_CSS = `
  .itp-grid td .item-number { font-weight: bold; }
  .itp-grid .activity { margin-top: 1px; }
  .pending-input { font-weight: bold; font-size: 8.5px; color: var(--danger); }
  .method-freq { margin-top: 2px; font-size: 8.5px; color: var(--muted); }
  table.itp-grid th.party-header, table.itp-grid td.party-cell { width: 8.5%; padding-left: 4px; padding-right: 4px; text-align: center; vertical-align: middle; }
  table.itp-grid th.party-header { font-size: 8px; line-height: 1.25; }
  /* A blocking (hold) level also gets a solid edge, so it still shows on a black-and-white print. */
  table.itp-grid td.party-cell-blocking { background: #f9eeee; border-left: 3px solid var(--primary); }
  .intervention-none { color: #aaa; }
  .iv-token { display: inline-flex; align-items: center; font-weight: bold; border-radius: 2px; padding: 1px 6px; white-space: nowrap; }
  /* Not yet notified = dimmed; notified = dashed; signed off = solid outline with a check mark. */
  .iv-token.signoff-pending { opacity: 0.45; }
  .iv-token.signoff-notified { outline: 1.5px dashed var(--ink); outline-offset: -1px; }
  .iv-token.signoff-signed_off { outline: 1px solid var(--ink); }
  .iv-token.signoff-proceeded_no_response { outline: 1.5px dotted var(--ink); outline-offset: -1px; }
  .signoff-mark { margin-left: 3px; font-size: 8px; }
  .signoff-check { vertical-align: -1px; }
  .legend { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 0 0 14px 0; padding: 6px 10px; border: 1px solid var(--line); font-size: 8.5px; break-inside: avoid; }
  .legend-item { display: flex; align-items: center; gap: 4px; }
  .legend-swatch { width: 9px; height: 9px; border-radius: 2px; }
  .legend-signoff { color: var(--muted); }
`;

/** Prepared, reviewed, approved, client: always in that order. */
function approvalCards(signoffs: ItpTemplateSignoff[]): SignatureCard[] {
  const rank = (label: string): number => {
    const i = ["prepared", "reviewed", "approved", "client"].findIndex((k) => label.toLowerCase().includes(k));
    return i === -1 ? 99 : i;
  };
  return [...signoffs]
    .sort((a, b) => rank(a.label) - rank(b.label))
    .map((s): SignatureCard => {
      const card = { role: s.label, name: s.name, date: s.date };
      if (!s.name) return { ...card, recorded: "Pending", tone: "warn" };
      if (s.onBehalf) return { ...card, name: `${s.name} (JAGS)`, recorded: "Accepted by JAGS on behalf of the client", tone: "warn" };
      return { ...card, recorded: /prepared/i.test(s.label) ? "Prepared electronically in QMP Inspect" : RECORDED_SIGN_OFF };
    });
}

export function itpIdentity(data: ItpTemplateData): DocumentIdentity {
  return {
    documentType: "Inspection and Test Plan",
    subject: `${data.organizationName} · ${data.projectNumber} · ${data.projectName}`,
    docNo: data.itpNumber,
    revision: data.revision,
    dateLabel: "Printed",
    date: docDate(data.generatedAt),
    status: sentenceCase((STATUS_LABEL[data.status] ?? data.status).toLowerCase()),
    organizationName: data.organizationName,
    branding: data.branding,
    generatedAt: data.generatedAt,
    landscape: true,
  };
}

export function buildItpHtml(data: ItpTemplateData): string {
  const levels = [...data.levelTypes].sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
  const levelIndexByCode = new Map(levels.map((lt, i) => [lt.code, i]));
  const levelLabelByCode = new Map(levels.map((lt) => [lt.code, lt.label]));
  const blockingCodes = new Set(levels.filter((lt) => lt.isBlocking).map((lt) => lt.code));
  const details: [string, string | null][] = [
    ["Title", data.title],
    ["Scope", data.scope],
    ["Discipline", data.discipline ?? null],
    ["Applicable standard", data.applicableStandard],
    ["Source specification", data.sourceSpec ?? null],
  ];
  return documentHtml({
    title: `${data.itpNumber} Inspection and Test Plan`,
    branding: data.branding,
    landscape: true,
    css: GRID_CSS,
    body: `
  ${data.statusNote ? `<div class="alert">${esc(data.statusNote)}</div>` : ""}
  ${docSection("Plan details", kvTable(details.filter(([, v]) => Boolean(v))))}
  ${renderLegend(levels)}
  ${data.sections.map((s) => renderSection(s, data.parties, data.interventions, data.signoffStatuses, levelIndexByCode, levelLabelByCode, blockingCodes)).join("")}
  ${docSection("Approvals and signatures", signatureGrid(approvalCards(data.signoffs)), "sig-section")}`,
  });
}
