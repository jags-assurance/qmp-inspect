import { Tx } from "@/components/domain/tx";
import type { ReactNode } from "react";
import Link from "next/link";
import { StatTile, StatGrid } from "@/components/ui/stat-tile";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { PageGuide } from "@/components/domain/page-guide";
import { QuickRaiseObservation } from "@/components/domain/quick-raise-observation";
import { T } from "@/components/domain/t";

export interface OverdueHoldRow {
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

// Plain-language "what to do here" guide — folded into the page's own Guide popover rather than an
// always-open box on the dashboard body (see admin-dashboard.tsx's matching comment for why).
const INSPECTOR_GUIDE: string[] = [
  "\"What to do next\" is your list for today, in order. Do the first one, then the next.",
  "Work given to you by name comes first, then the earliest planned day. \"Overdue\" means the planned day has passed.",
  "\"Waiting for a Hold\" means the work cannot start until that party has signed.",
  "A failed inspection stays in the list as \"Failed, inspect again\" until it passes.",
];

/** Home of a Field Engineer: the day's list first, then where the project stands, then figures to look up. */
export function InspectorDashboard({
  firstName,
  today,
  activeProjects,
  activeItps,
  pendingInspections,
  overdueHoldPoints,
  overdueHoldItems = [],
  clearancesWidget = null,
  workList,
  projectSteps,
}: {
  /** "What to do next": everything waiting for this person as one numbered list. */
  workList: ReactNode;
  /** The project's stages and its next step. */
  projectSteps: ReactNode;
  /** Streamed server widget: calibrations / certificates that are lapsed or lapsing. */
  clearancesWidget?: ReactNode;
  /** The worst overdue holds (capped), each deep-linking to its ITP. */
  overdueHoldItems?: OverdueHoldRow[];
  firstName: string;
  today: string;
  activeProjects: number;
  activeItps: number;
  pendingInspections: number;
  overdueHoldPoints: number;
}) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div>
      <PageHeader
        title={<Tx>Field Engineer Dashboard</Tx>}
        subtitle={
          <>
            <span suppressHydrationWarning>{greeting}, {firstName}</span> · {today}
          </>
        }
        guide={
          <PageGuide
            title="Field Engineer Dashboard — how this works"
            points={[
              "\"Overdue hold points\" are Holds and Witness points asked for but not signed in time, or still open after the planned day.",
              "Assignments outside an ITP (such as a factory test) are in the same list.",
              ...INSPECTOR_GUIDE,
            ]}
          />
        }
        primaryAction={
          // Starting work is the first line of the list below. Quick observation owns a side panel and a toast, so it must
          // never sit inside the header's "..." menu (that menu unmounts its content as soon as it closes).
          <QuickRaiseObservation />
        }
      />
      {/* One numbered list first, then where the project stands. Everything after that is for looking things up. */}
      <div className="mt-4 space-y-5">
        {workList}
        {projectSteps}
        {clearancesWidget}

        {overdueHoldItems.length > 0 && (
          <Section
            id="overdue-holds"
            className="scroll-mt-24"
            title={<Tx>Overdue hold points</Tx>}
            actions={
              <span className="text-xs text-muted">
                <T>Showing</T> {overdueHoldItems.length} <T>of</T> {overdueHoldPoints}<T>, oldest first</T>
              </span>
            }
          >
            <ul className="-my-2 divide-y divide-border">
              {overdueHoldItems.map((h) => (
                <li key={h.id}>
                  <Link
                    href={h.itpId ? `/inspect/itps/${h.itpId}` : "/inspect/itps"}
                    className="flex min-h-11 flex-col gap-0.5 rounded-md py-2 hover:bg-surface-subtle sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <span className="min-w-0 truncate text-sm font-medium text-ink" title={`${h.itpNumber} - ${h.activity}`}>
                      {h.itpNumber} - {h.activity}
                    </span>
                    <span className="text-xs text-muted [overflow-wrap:anywhere]">
                      {h.projectLabel} - {h.reason}
                      {h.plannedDate ? ` (${h.plannedDate})` : ""} - {h.daysOpen}<T>d</T>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <StatGrid max={3}>
          <StatTile
            label="Inspections in progress"
            value={pendingInspections}
            href="/inspect/inspections?result=in_progress"
            tone="info"
            icon={
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                <rect x="4" y="4" width="12" height="12" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
                <path d="M6.5 10l2 2 4-4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            }
          />
          <StatTile
            label="Active ITPs"
            value={activeItps}
            href="/inspect/itps"
            tone="gold"
            icon={
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                <rect x="5" y="3" width="10" height="14" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
                <path d="M7.5 7h5M7.5 10h5M7.5 13h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            }
          />
          <StatTile
            label="Active projects"
            value={activeProjects}
            href="/inspect/projects"
            tone="brand"
            icon={
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                <rect x="3" y="7" width="14" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
                <path d="M7 7V5.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 13 5.5V7" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            }
          />
        </StatGrid>

      </div>
    </div>
  );
}
