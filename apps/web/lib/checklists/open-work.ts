// Server-only read: every inspection that still has to be done, for the lists on Home, "next for you" and Start work.
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { ACTIVITY_SIGNOFF_PROGRESS_TABLE } from "@/lib/signoff/db-types";
import { INTERVENTION_LEVEL_TYPES_TABLE } from "@/lib/intervention-levels/types";
import { chunkIds, fetchAll } from "@/lib/supabase/fetch-all";
import { resolveSiteTimeZone, siteToday } from "@/lib/ncrs/site-date";
import { CHECKLIST_TEMPLATES_TABLE, INSPECTION_RECORDS_TABLE } from "./db-types";
import { loadArchivedTemplateIds } from "./archived-templates";
import { inspectionStates, type InspectionAttempt } from "./open-work-logic";
import { filterByArchive } from "./template-ui-logic";

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export interface OpenWork {
  templateId: string;
  itemId: string;
  organizationId: string;
  checklistNumber: string;
  itemNumber: string;
  activity: string;
  itpNumber: string;
  projectName: string;
  plannedDate: string | null;
  /** The planned day has passed at the project's site. */
  overdue: boolean;
  /** "failed": the last inspection failed, so it has to be inspected again. */
  status: "not_started" | "in_progress" | "failed";
  /** Given to this person by name. */
  mine: boolean;
  /** This person is doing it, or did the inspection that failed. */
  workedOnByMe: boolean;
}

interface Row {
  id: string;
  checklist_number: string;
  itp_item_id: string;
  itp_items: {
    item_number: string;
    activity: string;
    planned_date: string | null;
    assigned_to_user_id: string | null;
    itp_sections: { itps: { itp_number: string; projects: { name: string; organization_id: string; timezone: string | null } } };
  };
}

const SELECT =
  "id, checklist_number, itp_item_id, itp_items!inner(item_number, activity, planned_date, assigned_to_user_id, itp_sections!inner(itps!inner(itp_number, status, projects!inner(name, status, organization_id, timezone))))";

/**
 * Inspections not finished yet, on approved ITPs of projects that are not closed. Work given to somebody else is left
 * out unless this person worked on it. Every page is read: a cut-off list would read as "nothing to do".
 */
export async function loadOpenWork(supabase: Supabase, userId: string, opts: { onlyAssigned?: boolean } = {}): Promise<OpenWork[]> {
  const readAttempts = (templateIds: string[] | null) =>
    fetchAll<InspectionAttempt>((from, to) => {
      const q = supabase.from(INSPECTION_RECORDS_TABLE).select("id, checklist_template_id, overall_result, inspector_id, created_at");
      return (templateIds ? q.in("checklist_template_id", templateIds) : q).order("id").range(from, to).returns<InspectionAttempt[]>();
    });
  const [rows, archived, all] = await Promise.all([
    fetchAll<Row>((from, to) => {
      const q = supabase
        .from(CHECKLIST_TEMPLATES_TABLE)
        .select(SELECT)
        .in("itp_items.itp_sections.itps.status", ["approved", "client_accepted"])
        .in("itp_items.itp_sections.itps.projects.status", ["draft", "active", "on_hold"]);
      return (opts.onlyAssigned ? q.eq("itp_items.assigned_to_user_id", userId) : q).order("id").range(from, to).returns<Row[]>();
    }),
    loadArchivedTemplateIds(supabase),
    opts.onlyAssigned ? null : readAttempts(null),
  ]);
  const active = filterByArchive(rows, archived, "active");
  const attempts = all ?? (await Promise.all(chunkIds(active.map((t) => t.id)).map(readAttempts))).flat();
  const states = inspectionStates(attempts);
  const now = new Date();

  return active.flatMap((t): OpenWork[] => {
    const state = states.get(t.id);
    const status = state?.status ?? "not_started";
    if (status === "done") return [];
    const item = t.itp_items;
    const mine = item.assigned_to_user_id === userId;
    const workedOnByMe = state?.inspectorId === userId;
    if (!mine && !workedOnByMe && (item.assigned_to_user_id || status === "in_progress")) return [];
    const itp = item.itp_sections.itps;
    return [
      {
        templateId: t.id,
        itemId: t.itp_item_id,
        organizationId: itp.projects.organization_id,
        checklistNumber: t.checklist_number,
        itemNumber: item.item_number,
        activity: item.activity,
        itpNumber: itp.itp_number,
        projectName: itp.projects.name,
        plannedDate: item.planned_date,
        overdue: !!item.planned_date && item.planned_date < siteToday(now, resolveSiteTimeZone(itp.projects.timezone)),
        status,
        mine,
        workedOnByMe,
      },
    ];
  });
}

/** Which of these activities still wait for a Hold. Same rule as canCompleteInspection: a level set on the ITP counts even before its sign-off row exists. */
export async function loadHeldItems(supabase: Supabase, work: Pick<OpenWork, "itemId" | "organizationId">[]): Promise<Set<string>> {
  if (work.length === 0) return new Set();
  const orgOf = new Map(work.map((w) => [w.itemId, w.organizationId]));
  const ids = [...orgOf.keys()];
  type Cell = { itp_item_id: string; project_party_id: string; intervention: string; status?: string };
  const [progress, assigned, { data: levels, error }] = await Promise.all([
    Promise.all(chunkIds(ids).map((x) => fetchAll<Cell>((from, to) => supabase.from(ACTIVITY_SIGNOFF_PROGRESS_TABLE).select("itp_item_id, project_party_id, intervention, status").in("itp_item_id", x).order("id").range(from, to).returns<Cell[]>()))),
    Promise.all(chunkIds(ids).map((x) => fetchAll<Cell>((from, to) => supabase.from("activity_party_intervention").select("itp_item_id, project_party_id, intervention").in("itp_item_id", x).order("id").range(from, to).returns<Cell[]>()))),
    supabase.from(INTERVENTION_LEVEL_TYPES_TABLE).select("organization_id, code").eq("is_blocking", true).returns<{ organization_id: string; code: string }[]>(),
  ]);
  if (error) throw new Error(`Could not read the Hold levels: ${error.message}`);
  const blocking = new Set((levels ?? []).map((l) => `${l.organization_id}:${l.code}`));
  const key = (c: Cell) => `${c.itp_item_id}:${c.project_party_id}:${c.intervention}`;
  const rows = progress.flat();
  const signed = new Set(rows.filter((r) => r.status === "signed_off").map(key));
  return new Set(
    [...rows, ...assigned.flat()].filter((c) => !signed.has(key(c)) && blocking.has(`${orgOf.get(c.itp_item_id)}:${c.intervention}`)).map((c) => c.itp_item_id)
  );
}
