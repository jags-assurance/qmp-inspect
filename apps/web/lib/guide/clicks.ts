/**
 * The numbered click-by-click part of the guide: which box or button is next. Pure rules, no screen access.
 */

export type GuideDo = "fill" | "choose" | "tick" | "answer" | "add" | "sign" | "press";

/** The word in front of each label, e.g. "Fill in: Root cause". */
export const GUIDE_VERB: Record<GuideDo, string> = {
  fill: "Fill in",
  choose: "Choose",
  tick: "Tick",
  answer: "Answer",
  add: "Add",
  sign: "Sign",
  press: "Press",
};

export type ClickState = "done" | "now" | "later";

/** "now" is the first one still to do. A button that cannot be pressed yet stays "later". */
export function clickStates(items: { done: boolean; blocked: boolean }[]): ClickState[] {
  const next = items.findIndex((i) => !i.done);
  return items.map((i, n) => (i.done ? "done" : n === next && !i.blocked ? "now" : "later"));
}

/** "name:root_cause" is a form field by its name; "itp-first-item>name:activity" looks inside that part of the page only. */
export function parseTarget(target: string): { within: string | null; field: string | null; id: string | null } {
  const cut = target.indexOf(">");
  const own = target.slice(cut + 1);
  const field = own.startsWith("name:") ? own.slice(5) : null;
  return { within: cut < 0 ? null : target.slice(0, cut), field, id: field ? null : own };
}
