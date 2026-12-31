/** Pure rules of the Planner page. Dates are calendar days (yyyy-mm-dd). */

export type PlannerView = "today" | "week" | "two-weeks";
export const VIEW_DAYS: Record<PlannerView, number> = { today: 1, week: 7, "two-weeks": 14 };

export const isDay = (s: string | null | undefined): s is string =>
  !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

export const parseView = (v: string | undefined): PlannerView => (v === "today" || v === "two-weeks" ? v : "week");

export function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const daysFrom = (from: string, count: number) => Array.from({ length: count }, (_, i) => addDays(from, i));

export type JobStatus = "done" | "failed" | "in_progress" | "not_started";

/** Where an activity stands: by its latest inspection when it has a checklist, otherwise by its sign-offs. */
export function jobStatus(p: { hasChecklist: boolean; latest?: { overall_result: string | null } | null; signoffs: { status: string }[] }): JobStatus {
  if (p.latest) return p.latest.overall_result === null ? "in_progress" : p.latest.overall_result === "fail" ? "failed" : "done";
  if (!p.hasChecklist && p.signoffs.length > 0 && p.signoffs.every((s) => s.status === "signed_off" || s.status === "proceeded_no_response")) return "done";
  return "not_started";
}

export interface PlannerJob {
  itemId: string;
  plannedDate: string | null;
  assigneeId: string | null;
  status: JobStatus;
}

/** Splits the jobs into late ones, one list per day shown, and those without a date. Finished work shows only on its day. */
export function groupJobs<T extends PlannerJob>(jobs: T[], days: string[], today: string): { late: T[]; byDay: Map<string, T[]>; undated: T[] } {
  const byDay = new Map(days.map((d) => [d, [] as T[]]));
  const late: T[] = [];
  const undated: T[] = [];
  for (const j of jobs) {
    if (!j.plannedDate) {
      if (j.status !== "done") undated.push(j);
    } else if (byDay.has(j.plannedDate)) byDay.get(j.plannedDate)!.push(j);
    else if (j.plannedDate < today && j.status !== "done") late.push(j);
  }
  late.sort((a, b) => a.plannedDate!.localeCompare(b.plannedDate!));
  return { late, byDay, undated };
}

/** Open jobs for each person ("" = nobody yet), most first: who is busy and who is free. */
export function workload(jobs: PlannerJob[]): { id: string; count: number }[] {
  const n = new Map<string, number>();
  for (const j of jobs) if (j.status !== "done") n.set(j.assigneeId ?? "", (n.get(j.assigneeId ?? "") ?? 0) + 1);
  return [...n].map(([id, count]) => ({ id, count })).sort((a, b) => Number(!a.id) - Number(!b.id) || b.count - a.count);
}

/** Why a date change cannot be saved, or null. */
export function dateChangeProblem(p: { from: string | null; to: string | null; reason: string; today: string }): string | null {
  if (p.to !== null && !isDay(p.to)) return "Choose a valid date.";
  if (p.to === p.from) return "That is already the planned date. Choose another one.";
  if (p.to !== null && p.to < p.today) return "That date has passed. Choose today or a later date.";
  if (p.from && p.reason.trim().length < 3) return "Say in a few words why the date is changing.";
  if (p.reason.length > 300) return "Keep the reason under 300 characters.";
  return null;
}
