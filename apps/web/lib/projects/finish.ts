// Pure rules for "Finish project" (a "use server" file may only export async functions).
import type { DataBookGate } from "@/lib/databook/gates";
import type { ProjectCloseCounts } from "@/lib/projects/close-helpers";

export interface FinishItem {
  label: string;
  detail: string;
  href: string;
}

export const FINISH_BOOK_TITLE = "Final Quality Data Book";

/** Everything still open, once each: the Data Book checks, then what only blocks closing the project. */
export function finishRemaining(gates: DataBookGate[], counts: ProjectCloseCounts, projectId: string, activitiesWithoutEvidence = 0): FinishItem[] {
  const base = `/inspect/projects/${projectId}`;
  const out: FinishItem[] = gates.filter((g) => !g.ok).map((g) => ({ label: g.label, detail: g.fix ?? g.detail, href: g.href }));
  const add = (n: number | undefined, label: string, href: string) => {
    if (n) out.push({ label, detail: `${n} outstanding`, href });
  };
  add(activitiesWithoutEvidence, "Activities with no document or measurement attached", `${base}?tab=itps`);
  add(counts.draftInspections, "Inspections started but not finished", `/inspect/inspections?project=${projectId}&result=in_progress`);
  add(counts.pendingItpRevisions, "ITP changes waiting for approval", `${base}?tab=itps`);
  add(counts.unacknowledgedHandovers, "Handover waiting for the client's reply", `${base}?tab=data-book`);
  return out;
}

/** The next free number in this project: DB-001, DB-002, ... */
export function nextBookNumber(existing: string[]): string {
  const taken = new Set(existing.map((n) => n.trim().toUpperCase()));
  let n = existing.length + 1;
  while (taken.has(`DB-${String(n).padStart(3, "0")}`)) n += 1;
  return `DB-${String(n).padStart(3, "0")}`;
}
