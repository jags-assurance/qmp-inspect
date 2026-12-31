/** "2027-01-05" as "Tue 5 January 2027". Dates are plain calendar days, so no time zone is involved. */
export function formatDay(ymd: string): string {
  return new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(",", "");
}

export interface VisitDetails {
  itpNumber: string;
  activity: string;
  plannedDate?: string | null;
  project?: { name: string; project_number?: string | null; site_location?: string | null } | null;
}

/** What a party needs to plan a visit: what, when, where and for which project. One fact on each line. */
export function visitDetails(v: VisitDetails): string {
  const p = v.project;
  return [
    `${v.itpNumber} — ${v.activity}`,
    `Planned date: ${v.plannedDate ? formatDay(v.plannedDate) : "not set yet"}`,
    p ? `Project: ${p.name}${p.project_number ? ` (${p.project_number})` : ""}` : null,
    p?.site_location?.trim() ? `Place: ${p.site_location.trim()}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}
