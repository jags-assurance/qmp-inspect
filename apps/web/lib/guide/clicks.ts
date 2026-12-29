/**
 * The numbered click-by-click part of the guide: which box or button is next. Pure rules, no screen access.
 */

export type GuideDo = "fill" | "choose" | "tick" | "answer" | "add" | "sign" | "press" | "search";

/** The word in front of each label, e.g. "Fill in: Root cause". */
export const GUIDE_VERB: Record<GuideDo, string> = {
  fill: "Fill in",
  choose: "Choose",
  tick: "Tick",
  answer: "Answer",
  add: "Add",
  sign: "Sign",
  press: "Click here",
  search: "Search",
};

/** "info": this label explains the page and has no order. */
export type ClickState = "done" | "now" | "later" | "info";

/** "now" is the first one still to do. A button that cannot be pressed yet stays "later". */
export function clickStates(items: { done: boolean; blocked: boolean }[]): ClickState[] {
  const next = items.findIndex((i) => !i.done);
  return items.map((i, n) => (i.done ? "done" : n === next && !i.blocked ? "now" : "later"));
}

/** What is written on the buttons that have no label of their own in the guide. clicks.test.ts checks they still exist. */
const BUTTON_WORDS: Record<string, string> = {
  "itp-first-item>itp-add-item": "+ Add activity",
  "itp-first-item>itp-save-item": "Add activity",
  "itp-submit": "Submit for review",
  "itp-approve": "Approve",
  "itp-accept": "Accept ITP",
  "itp-notify-all": "Notify all pending",
  "itp-create": "Create ITP",
  "itp-from-scratch": "Build from scratch",
  "signoff-sign": "Sign off",
  "checklist-confirm": "Confirm AI-generated checklist",
  "inspection-start": "Start inspection",
  "inspection-next-item": "Next unanswered",
  "inspection-complete": "Complete inspection",
  "inspection-raise-ncr": "Raise NCR",
  "irn-issue": "Issue IRN",
  "ncr-raise": "Raise NCR",
  "ncr-save": "Save progress",
  "ncr-next": "Send for verification",
  "ncr-close": "Verify and close NCR",
  "punch-resolve": "Mark resolved",
  "punch-close": "Verify & close",
  "databook-create": "+ New Data Book",
  "databook-compile": "Compile Data Book",
  "databook-issue": "Issue for handover",
  "databook-handover": "Handover certificate",
  "handover-acknowledge": "Acknowledge receipt",
  "handover-confirm": "Confirm acceptance",
  "vault-upload": "Upload",
  "vault-approve": "Approve",
  "project-create": "Create project",
};

/** The button's own wording, for lists shown away from the page. Empty when nobody has written it down. */
export function ownWords(target: string): string {
  return target.startsWith("text:") ? target.slice(5) : (BUTTON_WORDS[target] ?? "");
}

/**
 * "name:root_cause" is a form field by its name; "itp-first-item>name:activity" looks inside that part of the page only.
 * "link:/inspect/ncrs/#" is a link by its address (# = any record), "text:Create role" a button by its words, and
 * "search" the page's search box.
 */
export function parseTarget(target: string): { within: string | null; field: string | null; id: string | null; link?: string; text?: string; search?: true } {
  if (target.startsWith("link:")) return { within: null, field: null, id: null, link: target.slice(5) };
  if (target.startsWith("text:")) return { within: null, field: null, id: null, text: target.slice(5) };
  if (target === "search") return { within: null, field: null, id: null, search: true };
  const cut = target.indexOf(">");
  const own = target.slice(cut + 1);
  const field = own.startsWith("name:") ? own.slice(5) : null;
  return { within: cut < 0 ? null : target.slice(0, cut), field, id: field ? null : own };
}
