export interface InspectionAttempt {
  checklist_template_id: string | null;
  overall_result: string | null;
  inspector_id?: string | null;
  created_at: string;
}

export interface InspectionState {
  status: "in_progress" | "failed" | "done";
  /** Who did the inspection this status comes from. */
  inspectorId: string | null;
}

/**
 * Where each checklist stands. An open inspection wins; otherwise the latest result counts, so a failed inspection
 * stays "failed" until a later one passes. Pure.
 */
export function inspectionStates(attempts: InspectionAttempt[]): Map<string, InspectionState> {
  const latest = new Map<string, InspectionAttempt>();
  for (const a of attempts) {
    if (!a.checklist_template_id) continue;
    const cur = latest.get(a.checklist_template_id);
    const open = a.overall_result === null;
    const curOpen = cur?.overall_result === null;
    const newer = !cur || (open !== curOpen ? open : a.created_at > cur.created_at);
    if (newer) latest.set(a.checklist_template_id, a);
  }
  return new Map(
    [...latest].map(([id, a]) => [id, { status: a.overall_result === null ? "in_progress" : a.overall_result === "fail" ? "failed" : "done", inspectorId: a.inspector_id ?? null }])
  );
}
