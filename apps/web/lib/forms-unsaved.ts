/** Rules for the "you have unsaved changes" question. Plain functions, used by components/domain/unsaved-guard.tsx. */

/** What the form holds now, as one string: compared with what it held before the person typed. */
export function formSnapshot(form: HTMLFormElement): string {
  const parts: string[] = [];
  new FormData(form).forEach((value, name) => {
    parts.push(`${name}=${typeof value === "string" ? value : value.size > 0 ? `${value.name}:${value.size}` : ""}`);
  });
  return parts.join("\u0001");
}

/** Search and filter forms hold nothing to lose. */
export const isGuardedForm = (form: HTMLFormElement) =>
  form.getAttribute("method")?.toLowerCase() !== "get" && form.getAttribute("role") !== "search" && !form.closest("[data-no-dirty]");

/** True when going from `from` to `to` takes the form off the screen (another page, or another tab of a project). */
export function leavesPage(from: URL, to: URL): boolean {
  if (to.origin !== from.origin || to.pathname !== from.pathname) return true;
  return ["tab", "section"].some((k) => from.searchParams.get(k) !== to.searchParams.get(k));
}

const SAFE_SAVE = /^\W*(save|update|add|create)\b/i;

/**
 * The button "Save" in the question would press, or null when saving from there is not safe: the form's own button
 * sends, approves, rejects or closes something, or cannot be pressed yet. The person then goes back and finishes it.
 */
export function saveButton(form: HTMLFormElement): HTMLButtonElement | null {
  const buttons = Array.from(form.querySelectorAll<HTMLButtonElement>('button[type="submit"], button:not([type])'));
  return buttons.find((b) => !b.disabled && SAFE_SAVE.test(b.textContent?.trim() ?? "")) ?? null;
}
