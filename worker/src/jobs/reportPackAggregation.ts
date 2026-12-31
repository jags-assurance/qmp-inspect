// Shared aggregation core for the client report packs (R109 monthly, and its weekly sibling) — one
// organisation, one date range [startIso, endIso), aggregated across ALL of that organisation's
// projects: first-time pass rate, inspections completed, NCR summary, and ITP completion %.
//
// Extracted out of generateMonthlyReportPack.ts so generateWeeklyReportPack.ts doesn't have to
// duplicate ~90 lines of identical Supabase queries/aggregation logic — both jobs only differ in
// how they compute the [startIso, endIso) window and how they label the period in their own
// template/CSV. The query/aggregation logic itself is generic over any date range, so it lives here
// once.
import { supabase } from "../supabase";
import { fetchAllIn } from "./dataBookHelpers";
import type { MonthlyReportProjectRow } from "./monthlyReportTemplate";

export interface InspectionRecordRow {
  id: string;
  project_id: string;
  itp_item_id: string;
  overall_result: "pass" | "fail" | "partial" | null;
  created_at: string;
}

export interface NcrRow {
  id: string;
  project_id: string;
  severity: "observation" | "minor_ncr" | "major_ncr";
  status: string;
  created_at: string;
  closed_at: string | null;
}

export interface ReportPackAggregate {
  organizationName: string;
  firstTimePassRate: number | null;
  firstTimePassCounts: { firstAttempts: number; firstTimePasses: number };
  inspectionsCompleted: number;
  ncrsOpened: number;
  ncrsClosed: number;
  ncrsBySeverity: { severity: string; opened: number; closed: number }[];
  itpCompletionRate: number | null;
  itpCompletionCounts: { clientAccepted: number; total: number };
  perProject: MonthlyReportProjectRow[];
}

/**
 * Loads and aggregates one organisation's KPIs for the half-open date range [startIso, endIso),
 * across all of that organisation's projects. Used by both generateMonthlyReportPack.ts (a
 * calendar-month window) and generateWeeklyReportPack.ts (a 7-day window) — see each file's own
 * `monthRange`/`weekRange` helper for how they compute the window they pass in here.
 */
export async function aggregateReportPackData(
  organizationId: string,
  startIso: string,
  endIso: string,
  projectId: string | null = null
): Promise<ReportPackAggregate> {
  const { data: organization, error: orgError } = await supabase
    .from("organizations")
    .select("id, name")
    .eq("id", organizationId)
    .single();

  if (orgError || !organization) {
    throw new Error(`Organization ${organizationId} not found: ${orgError?.message ?? "no row"}`);
  }

  let projectsQuery = supabase.from("projects").select("id, project_number, name").eq("organization_id", organizationId);
  if (projectId) projectsQuery = projectsQuery.eq("id", projectId);
  const { data: projects, error: projectsError } = await projectsQuery;

  if (projectsError) {
    throw new Error(`Failed to load projects for organization ${organizationId}: ${projectsError.message}`);
  }

  const projectRows = projects ?? [];
  if (projectId && projectRows.length === 0) {
    throw new Error(`Project ${projectId} does not belong to organization ${organizationId}`);
  }
  const projectIds = projectRows.map((p) => p.id);

  // Every read below is paged: the database returns at most 1000 rows per request, so a single read
  // under-counts a big portfolio without any error.
  // ITPs across the org's projects (all-time snapshot for completion %, per R109/compute.ts).
  type ItpRow = { id: string; project_id: string; status: "draft" | "under_review" | "approved" | "client_accepted" };
  const readNcrs = (column: "created_at" | "closed_at") =>
    fetchAllIn<NcrRow>("NCRs", projectIds, (ids, from, to) =>
      supabase
        .from("ncrs")
        .select("id, project_id, severity, status, created_at, closed_at")
        .in("project_id", ids)
        .gte(column, startIso)
        .lt(column, endIso)
        .order("id")
        .range(from, to)
        .returns<NcrRow[]>()
    );
  const [allItps, allRecords, openedRows, closedRows] = await Promise.all([
    fetchAllIn<ItpRow>("ITPs", projectIds, (ids, from, to) =>
      supabase.from("itps").select("id, project_id, status").in("project_id", ids).order("id").range(from, to).returns<ItpRow[]>()
    ),
    // Inspection records for the period - the same "overall_result is not null = completed" logic as
    // computeProjectKpis() in apps/web/lib/kpis/compute.ts, scoped to the reporting period.
    fetchAllIn<InspectionRecordRow>("inspection records", projectIds, (ids, from, to) =>
      supabase
        .from("inspection_records")
        .select("id, project_id, itp_item_id, overall_result, created_at")
        .in("project_id", ids)
        .gte("created_at", startIso)
        .lt("created_at", endIso)
        .order("created_at", { ascending: true })
        .order("id")
        .range(from, to)
        .returns<InspectionRecordRow[]>()
    ),
    readNcrs("created_at"),
    readNcrs("closed_at"),
  ]);
  // Defence in depth for project-scoped packs: the queries already filter by project_id, but a row for
  // any other project is dropped here too, so a project pack can never carry another project's figures.
  const inScope = new Set(projectIds);
  const itps = allItps.filter((r) => inScope.has(r.project_id));
  const inspectionRecords = allRecords.filter((r) => inScope.has(r.project_id));
  const ncrsOpenedInPeriod = openedRows.filter((n) => inScope.has(n.project_id) && n.created_at >= startIso && n.created_at < endIso);
  const ncrsClosedInPeriod = closedRows.filter((n) => inScope.has(n.project_id) && n.closed_at && n.closed_at >= startIso && n.closed_at < endIso);

  // --- First-time pass rate: activities whose FIRST EVER inspection was in the period. A re-inspection of
  // something first inspected earlier is not a first attempt (the KPI page counts the same way). ---
  const firstAttemptByItem = new Map<string, InspectionRecordRow>();
  for (const record of inspectionRecords) {
    if (record.itp_item_id && !firstAttemptByItem.has(record.itp_item_id)) firstAttemptByItem.set(record.itp_item_id, record);
  }
  const earlier = await fetchAllIn<{ itp_item_id: string }>("earlier inspection records", [...firstAttemptByItem.keys()], (ids, from, to) =>
    supabase
      .from("inspection_records")
      .select("itp_item_id")
      .in("itp_item_id", ids)
      .lt("created_at", startIso)
      .order("id")
      .range(from, to)
      .returns<{ itp_item_id: string }[]>()
  );
  for (const row of earlier) firstAttemptByItem.delete(row.itp_item_id);
  const firstAttempts = [...firstAttemptByItem.values()].filter((r) => r.overall_result !== null);
  const firstTimePasses = firstAttempts.filter((r) => r.overall_result === "pass");
  const firstTimePassRate = firstAttempts.length > 0 ? (firstTimePasses.length / firstAttempts.length) * 100 : null;

  // --- ITP completion % (all-time snapshot, per file header note) ---
  const clientAcceptedCount = itps.filter((itp) => itp.status === "client_accepted").length;
  const itpCompletionRate = itps.length > 0 ? (clientAcceptedCount / itps.length) * 100 : null;

  // --- NCR summary by severity ---
  const severities: NcrRow["severity"][] = ["observation", "minor_ncr", "major_ncr"];
  const ncrsBySeverity = severities
    .map((severity) => ({
      severity,
      opened: ncrsOpenedInPeriod.filter((n) => n.severity === severity).length,
      closed: ncrsClosedInPeriod.filter((n) => n.severity === severity).length,
    }))
    .filter((row) => row.opened > 0 || row.closed > 0);

  // --- Per-project breakdown ---
  const perProject: MonthlyReportProjectRow[] = projectRows.map((project) => ({
    projectId: project.id,
    projectNumber: project.project_number,
    projectName: project.name,
    inspectionsCompleted: inspectionRecords.filter((r) => r.project_id === project.id && r.overall_result !== null).length,
    ncrsOpened: ncrsOpenedInPeriod.filter((n) => n.project_id === project.id).length,
    ncrsClosed: ncrsClosedInPeriod.filter((n) => n.project_id === project.id).length,
  }));

  return {
    // A project pack is titled with its project so the PDF and spreadsheet say what they cover.
    organizationName: projectId && projectRows[0] ? `${organization.name} - ${projectRows[0].name}` : organization.name,
    firstTimePassRate,
    firstTimePassCounts: { firstAttempts: firstAttempts.length, firstTimePasses: firstTimePasses.length },
    inspectionsCompleted: inspectionRecords.filter((r) => r.overall_result !== null).length,
    ncrsOpened: ncrsOpenedInPeriod.length,
    ncrsClosed: ncrsClosedInPeriod.length,
    ncrsBySeverity,
    itpCompletionRate,
    itpCompletionCounts: { clientAccepted: clientAcceptedCount, total: itps.length },
    perProject,
  };
}
