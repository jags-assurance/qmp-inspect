// Pure rendering/eligibility for notification emails retried by the worker. Mirrors
// apps/web/lib/notifications/render.ts (the worker cannot import from apps/web); keep the two in step: everything from
// HTML_ESCAPES to renderNotificationEmailHtml is the same code, and a web test compares what both produce.

/** The web app's immediate send gets this head start before the worker may pick a notification row up. */
export const NOTIFICATION_HEAD_START_MS = 2 * 60_000;

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escapes text for safe interpolation into HTML element content or a double/single-quoted attribute. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

/**
 * A notification link must be a same-site path: a single leading "/" and not "//" (protocol-
 * relative) or "/\" (browsers treat a backslash as a slash). Returns the link or null.
 */
export function safeSitePath(link: string | null | undefined): string | null {
  if (!link) return null;
  if (!link.startsWith("/") || link.startsWith("//") || link.startsWith("/\\")) return null;
  // eslint-disable-next-line no-control-regex -- rejecting control characters is the point
  if (/[\u0000-\u001f\u007f]/.test(link)) return null;
  return link;
}

export const EMAIL_BURGUNDY = "#6b1e2c";

export interface EmailBrandOptions {
  /** Organisation display name for the co-brand line. */
  orgName?: string | null;
  /** Absolute http(s) URL of the organisation logo (optional). */
  orgLogoUrl?: string | null;
}

export interface BrandedEmailParams {
  title: string;
  /** Pre-escaped HTML for the body; or use bodyText for plain text (escaped here). */
  bodyHtml?: string;
  bodyText?: string | null;
  /** Same-site path for the button (validated with safeSitePath). */
  link?: string | null;
  /** Absolute http(s) URL for the button, used instead of link when valid. */
  absoluteLink?: string | null;
  buttonLabel?: string;
  appUrl: string;
  brand?: EmailBrandOptions;
  /** Finishes the footer line "You got this email because ...". */
  reason?: string;
  /** Hidden inbox preview text. Left out: the start of bodyText. */
  preheader?: string;
}

function safeHttpUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : null;
}

const DETAIL_LINE = /^([A-Z][A-Za-z ]{2,24}): (.+)$/;

/** Plain text as email HTML: the first line as a paragraph, and later "Planned date: ..." lines as a small table. */
function renderBodyText(text: string): string {
  const [first, ...rest] = text.trim().split("\n");
  const details = rest.map((line) => DETAIL_LINE.exec(line.trim()));
  if (rest.length === 0 || details.some((d) => !d)) return `<p style="margin:0 0 16px;">${escapeHtml(text).replace(/\n/g, "<br>")}</p>`;
  const rows = details
    .map((d) => `<tr><td valign="top" style="padding:6px 16px 6px 0;font-size:14px;color:#6b6b6b;white-space:nowrap;border-top:1px solid #eee7e7;">${escapeHtml(d![1])}</td><td valign="top" style="padding:6px 0;font-size:14px;color:#222222;border-top:1px solid #eee7e7;">${escapeHtml(d![2])}</td></tr>`)
    .join("");
  return `<p style="margin:0 0 12px;font-weight:bold;">${escapeHtml(first)}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;font-family:Arial,Helvetica,sans-serif;">${rows}</table>`;
}

/** Branded, email-client-safe wrapper: tables, inline CSS, 600px max, dark-mode tolerant. */
export function renderBrandedEmailHtml(params: BrandedEmailParams): string {
  const base = params.appUrl.replace(/\/+$/, "");
  const path = safeSitePath(params.link);
  const buttonHref = safeHttpUrl(params.absoluteLink) ?? (path && base ? base + path : null);
  const bodyHtml =
    params.bodyHtml ??
    renderBodyText(params.bodyText?.trim() ? params.bodyText : params.title);
  const logo = safeHttpUrl(base ? `${base}/jags-logo.png` : null);
  // The alt text is styled like the name, so the header still reads well when an inbox blocks pictures.
  const brandStyle = `font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;color:${EMAIL_BURGUNDY};`;
  const header = logo
    ? `<img src="${escapeHtml(logo)}" width="145" height="50" alt="JAGS Assurance" style="display:block;border:0;${brandStyle}">`
    : `<span style="${brandStyle}">JAGS Assurance</span>`;
  const orgName = params.brand?.orgName?.trim();
  const orgLogo = safeHttpUrl(params.brand?.orgLogoUrl);
  const coBrand = orgName
    ? `<tr><td style="background-color:#501623;padding:8px 24px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#f3e3e6;">${
        orgLogo ? `<img src="${escapeHtml(orgLogo)}" height="20" alt="" style="vertical-align:middle;border:0;margin-right:8px;max-width:120px;">` : ""
      }${escapeHtml(orgName)}</td></tr>`
    : "";
  const button = buttonHref
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0;"><tr><td align="center" bgcolor="${EMAIL_BURGUNDY}" style="background-color:${EMAIL_BURGUNDY};border-radius:6px;"><a href="${escapeHtml(buttonHref)}" style="display:inline-block;padding:12px 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;">${escapeHtml(params.buttonLabel ?? "Open in JAGS Assurance")}</a></td></tr></table><p style="margin:12px 0 0;font-size:12px;line-height:1.5;color:#6b6b6b;">If the button does not work, copy this link into your browser:<br><a href="${escapeHtml(buttonHref)}" style="color:${EMAIL_BURGUNDY};word-break:break-all;">${escapeHtml(buttonHref)}</a></p>`
    : "";
  const links = base
    ? `<a href="${escapeHtml(base)}/inspect/support" style="color:${EMAIL_BURGUNDY};">Help and support</a> &middot; <a href="${escapeHtml(base)}/privacy" style="color:${EMAIL_BURGUNDY};">Privacy</a> &middot; <a href="${escapeHtml(base)}/terms" style="color:${EMAIL_BURGUNDY};">Terms</a><br>`
    : "";
  const why = params.reason ? `You got this email because ${escapeHtml(params.reason)}.<br>` : "";
  const preview = params.preheader?.trim() || (params.bodyText ?? "").replace(/\s+/g, " ").trim().slice(0, 110);
  const pre = preview
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preview)}</div>`
    : "";
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escapeHtml(params.title)}</title></head><body style="margin:0;padding:0;background-color:#f4f1f1;">${pre}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f1f1" style="background-color:#f4f1f1;"><tr><td align="center" style="padding:24px 12px;"><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border-radius:8px;overflow:hidden;"><tr><td bgcolor="#ffffff" style="background-color:#ffffff;padding:18px 24px;border-bottom:4px solid ${EMAIL_BURGUNDY};">${header}</td></tr>${coBrand}<tr><td style="padding:28px 24px 16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#222222;background-color:#ffffff;"><h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#222222;">${escapeHtml(params.title)}</h1>${bodyHtml}${button}</td></tr><tr><td style="padding:16px 24px 24px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#6b6b6b;border-top:1px solid #e6e0e0;background-color:#ffffff;">${why}${links}This is an automated message from JAGS Assurance. Please do not reply to this email.</td></tr></table></td></tr></table></body></html>`;
}

const DOC_NUMBER = /\b[A-Z][A-Z0-9]+(?:[-/][A-Z0-9]+)*[-/]\d{2,}[A-Z0-9-]*\b/;

/** Subject line: the title, plus the record number from the text when the title does not name it ("NCR closed: NCR-0007"). */
export function emailSubject(title: string, body?: string | null): string {
  const number = DOC_NUMBER.exec(body ?? "")?.[0];
  return number && !DOC_NUMBER.test(title) ? `${title}: ${number}` : title;
}

const BUTTONS: [RegExp, string][] = [
  [/^\/inspect\/ncrs\/./, "Open the NCR"],
  [/^\/inspect\/itps\/./, "Open the ITP"],
  [/^\/inspect\/inspections\/./, "Open the inspection"],
  [/^\/inspect\/checklists\/./, "Open the checklist"],
  [/^\/inspect\/standalone\/./, "Open the assignment"],
  [/\/punch-list\?item=/, "Open the punch item"],
  [/^\/inspect\/vault\//, "Open the document"],
  [/^\/inspect\/handover/, "Open the handover"],
  [/\/data-book/, "Open the Data Book"],
];

/** Says what the button opens. */
export const emailButtonLabel = (link: string | null | undefined) => BUTTONS.find(([re]) => re.test(link ?? ""))?.[1] ?? "Open in JAGS Assurance";

/** What the recipient has to do, read from the notification's title: the button's words and why they were written to. */
const TASKS: [RegExp, string, string][] = [
  [/sign-off needed$/i, "Open and sign off", "your company signs off this activity"],
  [/review an ITP|needs approval$/i, "Review the ITP", "you review and approve ITPs on this project"],
  [/ready for your acceptance$/i, "Review and accept the ITP", "you accept ITPs for the client on this project"],
  [/^(ITP|Document) (returned|rejected)/i, "Open and correct it", "you prepared or uploaded this"],
  [/document awaiting your approval/i, "Review the document", "you are named as an approver of this document"],
  [/accept or reject an NCR/i, "Review and decide", "you decide on NCR dispositions for the client on this project"],
  [/decide on a correction request/i, "Review and decide", "you decide on correction requests"],
  [/^(Handover certificate .* issued|Reminder: acknowledge)/i, "Review and acknowledge", "you accept handovers for the client on this project"],
  [/^Handover certificate/i, "Open the Data Book", "you issued this handover or are responsible for the project"],
  [/without an owner$/i, "Assign someone", "you manage NCRs and nobody owns this one yet"],
  [/assigned to you/i, "", "this is assigned to you or your company"],
  [/ready to re-inspect$/i, "Run the inspection again", "you did or manage the inspection that failed"],
  [/awaiting (your )?verification$/i, "Check the fix", "you verify fixes on this project"],
  [/^(Reminder|Overdue|Expire|Expiring|Stuck Hold)|due soon$/i, "", "this is due or overdue, and you own it or follow it up"],
];

export function emailTask(title: string, link: string | null | undefined): { button: string; reason: string } {
  const task = TASKS.find(([re]) => re.test(title.trim()));
  return { button: task?.[1] || emailButtonLabel(link), reason: task?.[2] ?? "you work on this project in JAGS Assurance" };
}

/** Titles that ask for a decision: their link opens the page at its decision box (components/domain/jump-to-decision.tsx). */
const DECISION = /(review an ITP|needs approval|ready for your acceptance|accept or reject an NCR.*|decide on a correction request|awaiting (your )?verification)$|^(Handover certificate .* issued|Reminder: acknowledge)/i;

export function emailLink(title: string, link: string | null | undefined): string | null {
  const path = safeSitePath(link);
  if (!path || !DECISION.test(title.trim())) return path;
  const [page, hash] = path.split("#");
  return `${page}${page.includes("?") ? "&" : "?"}do=decide${hash ? `#${hash}` : ""}`;
}

/** Builds the HTML body of a notification email; every user-influenced value is escaped. */
export function renderNotificationEmailHtml(params: {
  title: string;
  body?: string | null;
  link?: string | null;
  appUrl: string;
  brand?: EmailBrandOptions;
}): string {
  const task = emailTask(params.title, params.link);
  return renderBrandedEmailHtml({
    title: params.title,
    bodyText: params.body,
    link: emailLink(params.title, params.link),
    buttonLabel: task.button,
    reason: task.reason,
    appUrl: params.appUrl,
    brand: params.brand,
  });
}

/** Whether a pending notification outbox row is old enough for the worker to take over from the web app. */
export function pastHeadStart(createdAt: string | null | undefined, now: number): boolean {
  if (!createdAt) return true;
  const at = Date.parse(createdAt);
  return !Number.isFinite(at) || now - at >= NOTIFICATION_HEAD_START_MS;
}

/** Mirror of apps/web/lib/notifications/undeliverable.ts: reserved/test domains can never be a real mailbox. */
export function isUndeliverableAddress(email: string | null | undefined): boolean {
  const trimmed = (email ?? "").trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at < 0) return true;
  const domain = trimmed.slice(at + 1);
  if (!domain || !domain.includes(".")) return true;
  return /\.(local|localhost|demo|test|invalid|example)$/.test(domain) || /^example\.[a-z]+$/.test(domain);
}

export type RecipientDecision = { send: true; email: string } | { send: false; reason: string };

/** Decides whether (and where) to send; there is no email-preference column, so only is_active and an address matter. */
export function resolveRecipient(
  rowEmail: string | null | undefined,
  user: { email: string | null; is_active: boolean } | null | undefined
): RecipientDecision {
  if (user && user.is_active === false) return { send: false, reason: "recipient user is inactive" };
  const email = rowEmail?.trim() || user?.email?.trim() || "";
  if (!email) return { send: false, reason: "no recipient email address" };
  if (isUndeliverableAddress(email)) return { send: false, reason: "test/demo recipient address (not a real mailbox)" };
  return { send: true, email };
}
