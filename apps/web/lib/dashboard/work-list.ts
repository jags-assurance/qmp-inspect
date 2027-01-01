import type { NextStepItem, NextStepNotifyGroup } from "./next-steps";
import type { Todo } from "./suggestions";

/**
 * The one numbered list on a staff home page: "do 1, then 2, then 3". Everything waiting for the person is merged here
 * so the same job never shows twice and only one thing is ever called first. Pure: no fetching.
 *
 * The order: what holds other people up, then what this person already started, then their own inspections, then the
 * checks and releases that follow an inspection.
 */
export interface WorkItem {
  id: string;
  title: string;
  /** Where it belongs: record number, project. */
  meta?: string;
  badge?: string;
  href: string;
  action: string;
}

export interface WorkChecklist {
  templateId: string;
  checklistNumber: string;
  activity: string;
  projectName: string;
  /** "failed": the last inspection failed and has to be done again. */
  status: "not_started" | "in_progress" | "failed";
  /** The planned day has passed. */
  overdue: boolean;
  /** A Hold is still open, so the work cannot start yet. */
  held?: boolean;
  /** Given to this person by name. */
  mine: boolean;
}

export interface WorkInput {
  signoffs: { items: NextStepItem[]; total: number; notify: NextStepNotifyGroup | null };
  todos: Todo[];
  holds: { count: number; oldestDays: number };
  checklists?: WorkChecklist[];
  ncrs?: { id: string; ncrNumber: string; description: string; dueDate: string | null; projectName: string }[];
  assignments?: { id: string; assignmentNumber: string; equipmentDescription: string; projectName: string }[];
  /** Master Library proposals waiting for an Admin. */
  proposals?: number;
  /** Admin: where to turn automatic notices on, when an organisation still has them off. */
  autoNoticeHref?: string | null;
  /** Today as YYYY-MM-DD. */
  today: string;
}

/** Checklists not started yet that get a line of their own; the rest become one line that opens Start work. */
export const MAX_TO_START = 3;

const join = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" · ");

/** What can be done now before what waits for a Hold; then given to this person, failed, and overdue. Otherwise the order given (earliest planned day first). */
export function byUrgency(a: WorkChecklist, b: WorkChecklist): number {
  const rank = (c: WorkChecklist) => (c.held ? 0 : 8) + (c.mine ? 4 : 0) + (c.status === "failed" ? 2 : 0) + (c.overdue ? 1 : 0);
  return rank(b) - rank(a);
}

export function buildWorkList(w: WorkInput): WorkItem[] {
  const items: WorkItem[] = [];

  for (const s of w.signoffs.items) {
    items.push({ id: `sign-${s.id}`, title: `Sign off: ${s.activity}`, meta: join(s.itpNumber, s.projectName), href: s.href, action: "Open and sign off" });
  }
  const moreSignoffs = w.signoffs.total - w.signoffs.items.length;
  if (moreSignoffs > 0) items.push({ id: "sign-more", title: `${moreSignoffs} more to sign off`, href: "/inspect/itps", action: "Open ITPs" });

  if (w.holds.count > 0) {
    items.push({
      id: "holds",
      title: w.holds.count === 1 ? "1 Hold is overdue and stops the work" : `${w.holds.count} Holds are overdue and stop the work`,
      meta: "Ask the party again, or sign it if it is yours",
      badge: `oldest ${w.holds.oldestDays}d`,
      href: "#overdue-holds",
      action: "See them",
    });
  }

  const checklists = w.checklists ?? [];
  const line = (c: WorkChecklist): WorkItem => ({
    id: `check-${c.templateId}`,
    title: `${c.status === "in_progress" ? "Finish the inspection" : c.status === "failed" ? "Failed, inspect again" : "Inspect"}: ${c.activity}`,
    meta: join(c.checklistNumber, c.projectName),
    badge: c.held ? "waiting for a Hold" : c.overdue ? "overdue" : undefined,
    href: `/inspect/checklists/${c.templateId}`,
    action: c.status === "in_progress" ? "Continue" : c.held ? "Open" : c.status === "failed" ? "Inspect again" : "Start",
  });
  items.push(...checklists.filter((c) => c.status === "in_progress").map(line));

  for (const n of w.ncrs ?? []) {
    items.push({
      id: `ncr-${n.id}`,
      title: `Work on NCR: ${n.description}`,
      meta: join(n.ncrNumber, n.projectName),
      badge: n.dueDate ? (n.dueDate < w.today ? "overdue" : `due ${n.dueDate}`) : undefined,
      href: `/inspect/ncrs/${n.id}`,
      action: "Open NCR",
    });
  }

  const toStart = checklists.filter((c) => c.status !== "in_progress").sort(byUrgency);
  items.push(...toStart.slice(0, MAX_TO_START).map(line));

  for (const a of w.assignments ?? []) {
    items.push({ id: `assignment-${a.id}`, title: `Finish the assignment: ${a.equipmentDescription}`, meta: join(a.assignmentNumber, a.projectName), href: `/inspect/standalone/${a.id}`, action: "Continue" });
  }

  for (const t of w.todos) items.push({ id: t.id, title: t.text, href: t.href, action: t.action });

  if (w.signoffs.notify) {
    const { count, approximate, href } = w.signoffs.notify;
    items.push({
      id: "notify",
      title: `${count}${approximate ? "+" : ""} ${count === 1 && !approximate ? "activity needs" : "activities need"} a sign-off, but nobody has been asked`,
      meta: "Open the ITP and press Notify on each one",
      href,
      action: "Open and notify",
    });
    if (w.autoNoticeHref) {
      items.push({ id: "auto-notice", title: "Let the app ask people to sign, so nobody has to press Notify", meta: "Sign-off automation, one switch", href: w.autoNoticeHref, action: "Turn it on" });
    }
  }
  if (w.proposals) {
    items.push({ id: "proposals", title: `${w.proposals} Master Library ${w.proposals === 1 ? "proposal needs" : "proposals need"} your decision`, href: "/inspect/itp-master/proposals", action: "Review" });
  }
  if (toStart.length > MAX_TO_START) {
    const more = toStart.length - MAX_TO_START;
    items.push({ id: "start-more", title: `${more} more ${more === 1 ? "inspection" : "inspections"} to start`, href: "/inspect/start-work", action: "Open Start work" });
  }
  return items;
}
