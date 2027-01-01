// Server-only reads for the Planner page.
import { loaded } from "@/lib/errors/load-error";
import { directoryClient } from "@/lib/ncrs/recipients";
import { loadArchivedTemplateIds } from "@/lib/checklists/archived-templates";
import { CHECKLIST_TEMPLATES_TABLE, INSPECTION_RECORDS_TABLE } from "@/lib/checklists/db-types";
import { INTERVENTION_LEVEL_TYPES_TABLE } from "@/lib/intervention-levels/types";
import { fetchProjectTimeZones } from "@/lib/projects/timezone";
import { ACTIVITY_SIGNOFF_PROGRESS_TABLE, DEFAULT_NOTICE_PERIOD_HOURS, NOTICE_PERIOD_CONFIGS_TABLE } from "@/lib/signoff/db-types";
import { evaluateNotice } from "@/lib/signoff/notice-check";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { jobStatus, type PlannerJob } from "./logic";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** The most activities read at once over all projects, for each of the dated and the undated ones. One project is read completely. */
export const PLANNER_LIMIT = 500;

interface ItemRow {
  id: string;
  item_number: string;
  activity: string;
  planned_date: string | null;
  notice_hours_override: number | null;
  assigned_to_user_id?: string | null;
  itp_sections: {
    itps: {
      id: string;
      itp_number: string;
      status: string;
      projects: { id: string; name: string; status: string; site_location: string | null; organization_id: string } | null;
    } | null;
  } | null;
}

export interface Job extends PlannerJob {
  itemNumber: string;
  activity: string;
  itpId: string;
  itpNumber: string;
  projectId: string;
  projectName: string;
  place: string | null;
  templateId: string | null;
  /** An open Hold: the work cannot start yet. */
  held: boolean;
  /** A party still to be told, and the planned day is closer than its notice period. */
  tellNow: string | null;
}

/** Reads a list of ids in pieces, side by side, so the address never gets too long. */
async function inPieces<T>(ids: string[], read: (piece: string[]) => PromiseLike<{ data: T[] | null }>): Promise<T[]> {
  const pieces: string[][] = [];
  for (let i = 0; i < ids.length; i += 100) pieces.push(ids.slice(i, i + 100));
  return (await Promise.all(pieces.map((p) => loaded(read(p), "the planned work")))).flatMap((r) => r.data ?? []);
}

/** Activities of approved ITPs planned up to `until`, and those without a date. */
export async function loadPlannerJobs(supabase: Client, p: { until: string; projectId: string }): Promise<{ jobs: Job[]; names: Map<string, string>; limited: boolean }> {
  const query = (dated: boolean, withPerson: boolean) => {
    let q = supabase
      .from("itp_items")
      .select(
        `id, item_number, activity, planned_date, notice_hours_override, ${withPerson ? "assigned_to_user_id, " : ""}itp_sections!inner(itps!inner(id, itp_number, status, projects!inner(id, name, status, site_location, organization_id)))`
      )
      .in("itp_sections.itps.status", ["approved", "client_accepted"])
      .in("itp_sections.itps.projects.status", ["draft", "active", "on_hold"]);
    if (p.projectId) q = q.eq("itp_sections.itps.projects.id", p.projectId);
    q = dated ? q.lte("planned_date", p.until).order("planned_date", { ascending: false }) : q.is("planned_date", null).order("created_at", { ascending: false });
    return q.order("id");
  };
  const read = (dated: boolean, withPerson: boolean): PromiseLike<{ data: ItemRow[] | null; error: { code?: string; message: string } | null }> =>
    p.projectId
      ? fetchAll<ItemRow>((from, to) => query(dated, withPerson).range(from, to).returns<ItemRow[]>()).then(
          (data) => ({ data, error: null }),
          (err: Error) => ({ data: null, error: { message: err.message } })
        )
      : query(dated, withPerson).limit(PLANNER_LIMIT).returns<ItemRow[]>();
  const both = (withPerson: boolean) => Promise.all([loaded(read(true, withPerson), "the planned work"), loaded(read(false, withPerson), "the planned work")]);
  let [dated, undated] = await both(true);
  // The person column arrives with 20261114000101: without it the page still works, with nobody assigned.
  if (dated.error || undated.error) [dated, undated] = await both(false);
  if (dated.error || undated.error) throw new Error(`Could not load the planned work: ${(dated.error ?? undated.error)!.message}`);

  const rows = [...(dated.data ?? []), ...(undated.data ?? [])].filter((r) => r.itp_sections?.itps?.projects);
  const ids = rows.map((r) => r.id);
  const projects = [...new Map(rows.map((r) => [r.itp_sections!.itps!.projects!.id, r.itp_sections!.itps!.projects!])).values()];
  const people = [...new Set(rows.map((r) => r.assigned_to_user_id).filter((x): x is string => !!x))];

  type SignRow = { itp_item_id: string; project_party_id: string; intervention: string; status: string };
  const [templates, records, progress, required, levelRes, hourRows, zones, users, archived] = await Promise.all([
    inPieces(ids, (x) => supabase.from(CHECKLIST_TEMPLATES_TABLE).select("id, itp_item_id").in("itp_item_id", x).order("created_at", { ascending: false }).returns<{ id: string; itp_item_id: string }[]>()),
    inPieces(ids, (x) =>
      supabase.from(INSPECTION_RECORDS_TABLE).select("itp_item_id, overall_result, created_at").in("itp_item_id", x).order("created_at", { ascending: false }).returns<{ itp_item_id: string; overall_result: string | null; created_at: string }[]>()
    ),
    inPieces(ids, (x) => supabase.from(ACTIVITY_SIGNOFF_PROGRESS_TABLE).select("itp_item_id, project_party_id, intervention, status").in("itp_item_id", x).returns<SignRow[]>()),
    inPieces(ids, (x) => supabase.from("activity_party_intervention").select("itp_item_id, project_party_id, intervention").in("itp_item_id", x).returns<Omit<SignRow, "status">[]>()),
    supabase.from(INTERVENTION_LEVEL_TYPES_TABLE).select("organization_id, code, label, is_blocking, default_notice_hours").returns<{ organization_id: string; code: string; label: string | null; is_blocking: boolean; default_notice_hours: number | null }[]>(),
    inPieces(projects.map((x) => x.id), (x) => supabase.from(NOTICE_PERIOD_CONFIGS_TABLE).select("project_id, intervention, hours").in("project_id", x).returns<{ project_id: string; intervention: string; hours: number | null }[]>()),
    fetchProjectTimeZones(supabase, projects.map((x) => x.id)),
    inPieces(people, (x) => directoryClient(supabase).from("users").select("id, full_name").in("id", x) as PromiseLike<{ data: { id: string; full_name: string | null }[] | null }>),
    loadArchivedTemplateIds(supabase),
  ]);

  const templateOf = new Map<string, string>();
  for (const t of templates) if (!archived.has(t.id) && !templateOf.has(t.itp_item_id)) templateOf.set(t.itp_item_id, t.id);
  const latestOf = new Map<string, { overall_result: string | null }>();
  for (const r of records) if (!latestOf.has(r.itp_item_id)) latestOf.set(r.itp_item_id, r);
  // A level set on the ITP grid counts as open even before its sign-off row exists, as on Start work.
  const signs = new Map<string, Map<string, SignRow>>();
  for (const r of [...required.map((x) => ({ ...x, status: "pending" })), ...progress]) {
    if (!signs.has(r.itp_item_id)) signs.set(r.itp_item_id, new Map());
    signs.get(r.itp_item_id)!.set(`${r.project_party_id}:${r.intervention}`, r);
  }
  const levels = new Map((levelRes.data ?? []).map((l) => [`${l.organization_id}:${l.code}`, l]));
  const hours = new Map(hourRows.map((h) => [`${h.project_id}:${h.intervention}`, h.hours]));
  const now = new Date();

  const jobs = rows.map((r): Job => {
    const itp = r.itp_sections!.itps!;
    const project = itp.projects!;
    const mine = [...(signs.get(r.id)?.values() ?? [])];
    const level = (code: string) => levels.get(`${project.organization_id}:${code}`);
    const status = jobStatus({ hasChecklist: templateOf.has(r.id), latest: latestOf.get(r.id), signoffs: mine });
    const short =
      status === "not_started"
        ? mine
            .filter((s) => s.status === "pending")
            .map((s) => {
              const need = r.notice_hours_override ?? hours.get(`${project.id}:${s.intervention}`) ?? level(s.intervention)?.default_notice_hours ?? DEFAULT_NOTICE_PERIOD_HOURS[s.intervention] ?? 24;
              return evaluateNotice(r.planned_date, need, level(s.intervention)?.label ?? s.intervention, now, zones.get(project.id));
            })
            .find((n) => n.status === "short_notice")
        : undefined;
    return {
      itemId: r.id,
      plannedDate: r.planned_date,
      assigneeId: r.assigned_to_user_id ?? null,
      status,
      itemNumber: r.item_number,
      activity: r.activity,
      itpId: itp.id,
      itpNumber: itp.itp_number,
      projectId: project.id,
      projectName: project.name,
      place: project.site_location?.trim() || null,
      templateId: templateOf.get(r.id) ?? null,
      held: mine.some((s) => s.status !== "signed_off" && !!level(s.intervention)?.is_blocking),
      tellNow: short?.message ?? null,
    };
  });
  return {
    jobs,
    names: new Map(users.map((u) => [u.id, u.full_name?.trim() || "Unnamed person"])),
    limited: !p.projectId && ((dated.data ?? []).length >= PLANNER_LIMIT || (undated.data ?? []).length >= PLANNER_LIMIT),
  };
}
