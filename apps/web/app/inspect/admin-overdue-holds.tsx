import { cache } from "react";
import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { StatTile } from "@/components/ui/stat-tile";
import { Watchlist } from "@/components/ui/watchlist";
import { T } from "@/components/domain/t";
import { getTranslator } from "@/lib/i18n/server";
import { siteToday } from "@/lib/ncrs/site-date";
import { loadError } from "@/lib/errors/load-error";

export interface OverdueHoldPointItem {
  id: string;
  itpId: string | null;
  activity: string;
  itpNumber: string;
  projectLabel: string;
  daysOpen: number;
  /** "Notice period passed" or "Planned date passed". */
  reason: string;
  plannedDate: string | null;
}

/**
 * Portfolio-wide overdue hold points — one database round trip. This used to be a 4-level nested
 * embed plus two dependent lookups filtered in JavaScript (~1.2s under row-level security); the
 * overdue_hold_points() function (20261002140000_overdue_hold_points_function.sql) does the access
 * check once per project and returns the finished list in ~12ms. Lives in its own server module so
 * the dashboard can stream it behind <Suspense> instead of every tile waiting for it. React `cache`
 * dedupes the work so the KPI tile and the watchlist card, rendered separately, share one call.
 */
export const getOverdueHoldPoints = cache(async (): Promise<OverdueHoldPointItem[]> => {
  const supabase = await createSupabaseServerClient();
  // The function isn't in the generated Database type yet — same narrow, documented escape hatch
  // used for acknowledge_handover().
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)("overdue_hold_points");
  if (error) throw loadError("overdue hold points", { error: error });
  // Notices can go out weeks ahead. A sign-off is late only once the work is due, not when the notice time ends.
  const today = siteToday();
  return (
    (data ?? []) as {
      id: string;
      itp_id: string | null;
      activity: string;
      itp_number: string;
      project_label: string;
      days_open: number;
      reason?: string | null;
      planned_date?: string | null;
    }[]
  ).filter((row) => !row.planned_date || row.planned_date <= today).map(
    (row) => ({
      id: row.id,
      itpId: row.itp_id,
      activity: row.activity ?? "—",
      itpNumber: row.itp_number ?? "—",
      projectLabel: row.project_label,
      daysOpen: row.days_open,
      reason: row.reason ?? "Notice period passed",
      plannedDate: row.planned_date ?? null,
    })
  );
});

const CLOCK_ICON = (
  <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
    <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.5" />
    <path d="M10 6v4.5l3 2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export async function OverdueHoldsTile() {
  const items = await getOverdueHoldPoints();
  return <StatTile label="Overdue hold points" value={items.length} href={items.length > 0 ? "#overdue-holds" : undefined} tone="danger" icon={CLOCK_ICON} />;
}

export async function OverdueHoldsCard() {
  const tl = await getTranslator();
  const items = await getOverdueHoldPoints();
  if (items.length === 0) return null;
  return (
    <Watchlist
      anchorId="overdue-holds"
      title={tl("Overdue hold points")}
      total={items.length}
      description="Holds and Witness points not signed in time, or still open after the planned day."
      items={items}
      emptyText="No overdue hold points."
      renderItem={(item) => (
        <Link
          href={item.itpId ? `/inspect/itps?itp=${item.itpId}` : "/inspect/itps"}
          className="block min-h-11 rounded-md px-1.5 py-1 hover:bg-surface-subtle"
        >
          <span className="block text-ink [overflow-wrap:anywhere]">{item.activity}</span>
          <span className="mt-0.5 flex items-center justify-between gap-3 text-xs">
            <span className="min-w-0 truncate text-muted" title={`${item.itpNumber} · ${item.projectLabel}`}>
              {item.projectLabel}
            </span>
            <span className="shrink-0 whitespace-nowrap font-semibold text-danger">{item.daysOpen}<T>d overdue</T></span>
          </span>
          <span className="mt-0.5 block text-xs text-muted">
            {item.reason}
            {item.plannedDate ? ` (planned ${item.plannedDate})` : ""}
          </span>
          <span className="mt-1 block text-xs font-medium text-burgundy"><T>Review →</T></span>
        </Link>
      )}
    />
  );
}
