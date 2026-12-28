import type { PDFOptions } from "puppeteer";
import { JAGS_LOGO_DATA_URI } from "./jagsLogo";
import { shortSeal } from "./integritySeal";

/**
 * The one design every generated PDF uses: page size and margins, the title block repeated on every page, colours,
 * type sizes, tables, result panel and signature blocks. Templates only supply content. Change the look here,
 * never in a single template, so reports, release notes, certificates and the data book cannot drift apart.
 */

/** Bump when the layout changes: regenerating an unchanged record then produces a copy in the new layout. */
export const DOCUMENT_DESIGN_VERSION = 2;

export interface DocumentBranding {
  engagementMode?: "jags_led" | "co_branded" | "white_label";
  logoUrl?: string | null;
  brandPrimaryColor?: string | null;
  brandAccentColor?: string | null;
}

/** What the title block and footer print. */
export interface DocumentIdentity {
  /** "Inspection Report", "Inspection Release Note", ... */
  documentType: string;
  /** Second line of the title block: client and project. */
  subject?: string | null;
  docNo: string;
  revision?: string | number | null;
  dateLabel?: string;
  date?: string | null;
  status?: string | null;
  organizationName?: string | null;
  branding?: DocumentBranding;
  /** Hash of the source content; printed as a short seal. */
  contentHash?: string | null;
  generatedAt: Date;
  landscape?: boolean;
  /** Replaces "Uncontrolled when printed". */
  footerNote?: string;
}

export function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function cell(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === "" ? "&mdash;" : esc(String(value));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "27 Dec 2026" (UTC): readable everywhere, unlike 05-06-2026. An em dash when empty, the raw text when unreadable. */
export function docDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return `${String(d.getUTCDate()).padStart(2, "0")} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "27 Dec 2026, 11:04 UTC". */
export function docDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return `${docDate(d)}, ${d.toISOString().slice(11, 16)} UTC`;
}

/** "client_accepted" -> "Client accepted"; the usual abbreviations stay in capitals. */
export function sentenceCase(value: string | null | undefined): string {
  if (!value) return "";
  const text = value.replace(/_/g, " ").trim();
  return (text.charAt(0).toUpperCase() + text.slice(1)).replace(/\b(ncr|irn|itp|fat|tpi)\b/gi, (m) => m.toUpperCase());
}

// ── Colours ───────────────────────────────────────────────────────────────────────────────────────

const HEX = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/;
const DEFAULT_PRIMARY = "#6B1E2C";
const DEFAULT_ACCENT = "#F5C518";
const INK = "#1C1C1E";

function luminance(hex: string): number {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The organisation's colours, with text colours that stay readable whatever they picked. */
export function documentPalette(branding?: DocumentBranding): { primary: string; accent: string; onPrimary: string; heading: string } {
  const pick = (v: string | null | undefined, fallback: string) => (v && HEX.test(v) ? v : fallback);
  const primary = pick(branding?.brandPrimaryColor, DEFAULT_PRIMARY);
  const accent = pick(branding?.brandAccentColor, DEFAULT_ACCENT);
  const readable = 1.05 / (luminance(primary) + 0.05) >= 4.5; // white text on it, or it as text on white
  return { primary, accent, onPrimary: readable ? "#ffffff" : INK, heading: readable ? primary : INK };
}

// ── Title block and footer (Puppeteer templates: inline styles only, images as data URIs) ─────────

/** Which logos the title block shows. White label shows only the client's; without a client logo it is JAGS's own. */
export function brandLogos(identity: Pick<DocumentIdentity, "branding" | "organizationName">): { src: string; alt: string }[] {
  const mode = identity.branding?.engagementMode ?? "jags_led";
  const jags = { src: JAGS_LOGO_DATA_URI, alt: "JAGS Assurance" };
  const url = identity.branding?.logoUrl ?? null;
  if (!url || mode === "jags_led") return [jags];
  const client = { src: url, alt: `${identity.organizationName || "Client"} logo` };
  return mode === "white_label" ? [client] : [jags, client];
}

const FONT = "Arial, Helvetica, sans-serif";

function headerTemplate(identity: DocumentIdentity): string {
  const { primary, accent, heading } = documentPalette(identity.branding);
  const logos = brandLogos(identity);
  const maxWidth = logos.length > 1 ? 26 : 42;
  const logoHtml = logos
    .map((l) => `<img src="${esc(l.src)}" alt="${esc(l.alt)}" style="max-height:13mm;max-width:${maxWidth}mm;object-fit:contain;display:block" />`)
    .join("");
  const rows: [string, string][] = [
    ["Document no.", identity.docNo],
    ...(identity.revision === null || identity.revision === undefined ? [] : ([["Revision", String(identity.revision)]] as [string, string][])),
    ...(identity.date ? ([[identity.dateLabel ?? "Issue date", identity.date]] as [string, string][]) : []),
    ...(identity.status ? ([["Status", identity.status]] as [string, string][]) : []),
  ];
  const line = "0.5px solid #b8b0a8";
  return `<div style="width:100%;padding:0 15mm;margin-top:3mm;font-family:${FONT};color:${INK};-webkit-print-color-adjust:exact;">
    <div style="display:flex;align-items:stretch;height:21mm;border:${line};border-top:2.5px solid ${primary};border-bottom:1.5px solid ${accent};background:#fff;">
      <div style="width:${logos.length > 1 ? 62 : 50}mm;display:flex;align-items:center;justify-content:center;gap:3mm;border-right:${line};">${logoHtml}</div>
      <div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:0 3mm;">
        <div style="font-size:12.5px;font-weight:bold;letter-spacing:0.4px;text-transform:uppercase;color:${heading};">${esc(identity.documentType)}</div>
        ${identity.subject ? `<div style="font-size:7.5px;line-height:1.35;color:#444;margin-top:1mm;">${esc(identity.subject)}</div>` : ""}
      </div>
      <div style="width:60mm;border-left:${line};display:flex;flex-direction:column;">
        ${rows
          .map(
            ([label, value], i) =>
              `<div style="flex:1;display:flex;align-items:center;${i ? `border-top:${line};` : ""}"><span style="width:19mm;padding-left:2mm;font-size:6.5px;color:#666;text-transform:uppercase;letter-spacing:0.2px;">${esc(label)}</span><span style="flex:1;font-size:7.5px;font-weight:bold;padding-right:1mm;">${esc(value)}</span></div>`
          )
          .join("")}
      </div>
    </div>
  </div>`;
}

function footerTemplate(identity: DocumentIdentity): string {
  const seal = shortSeal(identity.contentHash);
  const maker = identity.branding?.engagementMode === "white_label" ? "Powered by JAGS Assurance" : "JAGS Assurance · QMP Inspect";
  return `<div style="width:100%;padding:0 15mm;font-family:${FONT};font-size:7px;color:#666;">
    <div style="border-top:0.5px solid #b8b0a8;padding-top:1.5mm;display:flex;justify-content:space-between;gap:6mm;">
      <span>${esc(maker)} &middot; ${esc(identity.footerNote ?? "Uncontrolled when printed")}</span>
      ${seal ? `<span>Content seal ${seal}</span>` : ""}
      <span>Generated ${esc(docDateTime(identity.generatedAt))}</span>
      <span style="color:${INK};font-weight:bold;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
    </div>
  </div>`;
}

/** Page margins, shared by the stylesheet and the print call so the two can never disagree. */
const MARGIN = { top: "33mm", right: "15mm", bottom: "17mm", left: "15mm" };

export function documentPdfOptions(identity: DocumentIdentity): PDFOptions {
  return {
    format: "A4",
    landscape: identity.landscape === true,
    printBackground: true,
    preferCSSPageSize: true,
    margin: MARGIN,
    displayHeaderFooter: true,
    headerTemplate: headerTemplate(identity),
    footerTemplate: footerTemplate(identity),
  };
}

// ── Body ──────────────────────────────────────────────────────────────────────────────────────────

export function documentCss(branding?: DocumentBranding, landscape = false): string {
  const { primary, accent, onPrimary, heading } = documentPalette(branding);
  return `
  @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: ${MARGIN.top} ${MARGIN.right} ${MARGIN.bottom} ${MARGIN.left}; }
  :root {
    --primary: ${primary}; --accent: ${accent}; --on-primary: ${onPrimary}; --heading: ${heading};
    --ink: ${INK}; --muted: #5f5b57; --line: #d3ccc5; --tint: #f8f6f3;
    --success: #1f7a4d; --warning: #8f5a00; --danger: #b3261e;
  }
  * { box-sizing: border-box; }
  /* 1px inside the printable width, or Chrome clips the right-hand border of full-width tables. */
  body { margin: 0; padding: 0 1px; font-family: ${FONT}; font-size: 10px; line-height: 1.45; color: var(--ink); background: #fff; }
  p { margin: 0 0 8px 0; }
  a { color: var(--heading); }
  small, .small { font-size: 8.5px; color: var(--muted); }

  h2 { font-size: 11.5px; line-height: 1.3; color: var(--heading); margin: 0 0 6px 0; padding-bottom: 3px; border-bottom: 1px solid var(--heading); break-after: avoid; }
  h3 { font-size: 10px; margin: 12px 0 5px 0; break-after: avoid; }
  .section { margin-bottom: 14px; }
  .keep { break-inside: avoid; }

  table.kv, table.grid { width: 100%; border-collapse: collapse; font-size: 9.5px; margin: 0 0 8px 0; }
  table.kv th, table.kv td, table.grid th, table.grid td { border: 1px solid var(--line); padding: 5px 8px; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
  table.kv th { width: 30%; background: var(--tint); font-weight: bold; color: #3a3734; }
  table.grid thead { display: table-header-group; }
  table.grid thead th { background: var(--primary); border-color: var(--primary); color: var(--on-primary); font-size: 9px; font-weight: bold; overflow-wrap: normal; }
  table.grid tbody tr:nth-child(even) { background: var(--tint); }
  table.kv tr, table.grid tr { break-inside: avoid; }
  .center { text-align: center !important; }
  .nowrap { white-space: nowrap; }
  .strong { font-weight: bold; }
  .ok { color: var(--success); font-weight: bold; }
  .warn { color: var(--warning); font-weight: bold; }
  .bad { color: var(--danger); font-weight: bold; }
  .muted { color: var(--muted); }

  .result { display: flex; align-items: stretch; margin-bottom: 14px; border: 1px solid var(--line); border-left: 5px solid var(--tone); break-inside: avoid; }
  .result.t-ok { --tone: var(--success); } .result.t-warn { --tone: var(--warning); } .result.t-bad { --tone: var(--danger); }
  .result-main { flex: 1; padding: 9px 12px; }
  .result-title { font-size: 14px; line-height: 1.3; font-weight: bold; color: var(--tone); }
  .result-text { margin-top: 2px; font-size: 9.5px; }
  .result-stats { display: flex; background: var(--tint); }
  .result-stat { min-width: 62px; padding: 9px 8px; text-align: center; border-left: 1px solid var(--line); font-size: 8px; color: var(--muted); }
  .result-stat b { display: block; font-size: 14px; line-height: 1.3; color: var(--ink); }

  .note { padding: 7px 10px; margin: 0 0 8px 0; background: var(--tint); border-left: 3px solid var(--primary); break-inside: avoid; }
  .alert { padding: 7px 10px; margin: 0 0 12px 0; border: 1px solid var(--danger); border-left-width: 5px; color: var(--danger); font-weight: bold; break-inside: avoid; }

  .sig-section { break-inside: avoid; }
  .sig-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .sig-grid.even { grid-template-columns: repeat(2, 1fr); }
  ${landscape ? ".sig-grid, .sig-grid.even { grid-template-columns: repeat(4, 1fr); }" : ""}
  .sig-card { display: flex; flex-direction: column; border: 1px solid var(--line); border-top: 2.5px solid var(--primary); break-inside: avoid; }
  .sig-head { flex: 1; min-height: 34px; padding: 5px 8px; background: var(--tint); }
  .sig-role { font-size: 8.5px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.3px; color: var(--heading); }
  .sig-org { font-size: 8.5px; color: var(--muted); }
  .sig-row { display: flex; align-items: center; height: 21px; padding: 0 8px; border-top: 1px solid var(--line); font-size: 9.5px; }
  .sig-row.sign { height: auto; min-height: 46px; padding-top: 2px; padding-bottom: 2px; }
  .sig-row .k { width: 50px; flex-shrink: 0; font-size: 7.5px; color: var(--muted); text-transform: uppercase; }
  .sig-row .v { flex: 1; min-width: 0; font-weight: bold; overflow: hidden; }
  .sig-row .v img { display: block; max-height: 40px; max-width: 100%; object-fit: contain; }
  .sig-row .v .recorded { font-weight: normal; font-size: 8px; line-height: 1.3; color: var(--success); display: block; }
  .sig-row .v .recorded.warn { color: var(--warning); } .sig-row .v .recorded.muted { color: var(--muted); }

  .photo-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .photo { margin: 0; border: 1px solid var(--line); break-inside: avoid; }
  .photo img { display: block; width: 100%; height: 120px; object-fit: contain; background: var(--tint); }
  .photo figcaption { padding: 4px 6px; border-top: 1px solid var(--line); font-size: 8px; line-height: 1.35; }

  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
  .kpi { border: 1px solid var(--line); border-top: 2.5px solid var(--primary); padding: 8px 10px; }
  .kpi-label { font-size: 8px; color: var(--muted); }
  .kpi-value { font-size: 16px; line-height: 1.4; font-weight: bold; color: var(--heading); }
  .kpi-sub { font-size: 8px; color: var(--muted); }

  .verify { display: flex; align-items: center; gap: 12px; margin-top: 12px; padding: 8px 10px; border: 1px solid var(--line); break-inside: avoid; font-size: 8.5px; }
  .verify img { width: 68px; height: 68px; }
  .verify .url { overflow-wrap: anywhere; color: var(--muted); }

  .watermark { position: fixed; top: 38%; left: 0; right: 0; text-align: center; white-space: nowrap; font-weight: bold; letter-spacing: 8px; color: rgba(179, 38, 30, 0.09); transform: rotate(-30deg); pointer-events: none; }
`;
}

export function documentHtml(opts: { title: string; branding?: DocumentBranding; landscape?: boolean; css?: string; watermark?: string | null; body: string }): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(opts.title)}</title>
<style>${documentCss(opts.branding, opts.landscape)}${opts.css ?? ""}</style>
</head>
<body>
${opts.watermark ? `<div class="watermark" style="font-size:${Math.min(100, Math.round(800 / opts.watermark.length))}px">${esc(opts.watermark)}</div>` : ""}
${opts.body}
</body>
</html>`;
}

export function section(title: string, bodyHtml: string, className = ""): string {
  return `<div class="section${className ? ` ${className}` : ""}"><h2>${esc(title)}</h2>${bodyHtml}</div>`;
}

/** Label / value table. Values are escaped here. */
export function kvTable(rows: [string, string | null | undefined][]): string {
  return `<table class="kv"><tbody>${rows.map(([l, v]) => `<tr><th>${esc(l)}</th><td>${cell(v)}</td></tr>`).join("")}</tbody></table>`;
}

/** Records table. Cells are HTML: the caller escapes them. */
export function gridTable(headers: string[], rows: string[][], widths?: string[]): string {
  const head = headers.map((h, i) => `<th${widths?.[i] ? ` style="width:${widths[i]}"` : ""}>${esc(h)}</th>`).join("");
  return `<table class="grid"><thead><tr>${head}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

export type Tone = "ok" | "warn" | "bad";

export function resultPanel(tone: Tone, title: string, text: string, stats: [string, string | number][] = []): string {
  return `<div class="result t-${tone}"><div class="result-main"><div class="result-title">${esc(title)}</div><div class="result-text">${esc(text)}</div></div>${
    stats.length ? `<div class="result-stats">${stats.map(([l, v]) => `<div class="result-stat"><b>${esc(String(v))}</b>${esc(l)}</div>`).join("")}</div>` : ""
  }</div>`;
}

export interface SignatureCard {
  role: string;
  organisation?: string | null;
  name?: string | null;
  /** Drawn signature as a PNG/JPEG data URI, or typed text. */
  signature?: string | null;
  /** Printed in the signature space when the act was recorded in the app and nothing was drawn. Never set it for a mere name. */
  recorded?: string | null;
  /** Colour of that text: ok (default), warn for awaited or on-behalf, muted for not required. */
  tone?: "ok" | "warn" | "muted";
  date?: string | null;
}

const SIGNATURE_IMAGE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;

/** One signature block for every document: same size, same order (name, signature, date), blank space when unsigned. */
export function signatureGrid(cards: SignatureCard[]): string {
  return `<div class="sig-grid${cards.length === 2 || cards.length === 4 ? " even" : ""}">${cards
    .map((c) => {
      const signature = c.signature
        ? SIGNATURE_IMAGE.test(c.signature)
          ? `<img src="${c.signature}" alt="Signature" />`
          : c.signature.startsWith("data:")
            ? ""
            : esc(c.signature)
        : c.recorded
          ? `<span class="recorded${c.tone && c.tone !== "ok" ? ` ${c.tone}` : ""}">${esc(c.recorded)}</span>`
          : "";
      return `<div class="sig-card"><div class="sig-head"><div class="sig-role">${esc(c.role)}</div><div class="sig-org">${c.organisation ? esc(c.organisation) : ""}</div></div><div class="sig-row"><span class="k">Name</span><span class="v">${c.name ? esc(c.name) : ""}</span></div><div class="sig-row sign"><span class="k">Signature</span><span class="v">${signature}</span></div><div class="sig-row"><span class="k">Date</span><span class="v">${c.date ? esc(docDate(c.date)) : ""}</span></div></div>`;
    })
    .join("")}</div>`;
}

export const RECORDED_SIGN_OFF = "Signed off electronically in QMP Inspect";

/** Photos in equal frames, numbered so the text can refer to them. */
export function photoGrid(photos: { dataUri: string; label?: string | null; caption?: string | null }[]): string {
  return `<div class="photo-grid">${photos
    .map(
      (p, i) =>
        `<figure class="photo"><img src="${p.dataUri}" alt="Evidence photo ${i + 1}" /><figcaption><b>Photo ${i + 1}</b>${p.label ? ` &middot; ${esc(p.label)}` : ""}${p.caption ? `<br />${esc(p.caption)}` : ""}</figcaption></figure>`
    )
    .join("")}</div>`;
}

/** Coordinates only when the value holds a decimal pair (last pair wins); otherwise the value as is. */
export function formatLocation(value: string | null | undefined): string | null {
  if (!value) return null;
  const re = /(-?\d{1,3}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)/g;
  let last: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(value)) !== null) last = m;
  return last ? `Lat ${last[1]}, Long ${last[2]}` : value;
}
