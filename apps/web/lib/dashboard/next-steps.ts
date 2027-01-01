import type { SupabaseClient } from "@supabase/supabase-js";
import { ACTIVITY_SIGNOFF_PROGRESS_TABLE, type SignoffStatus } from "@/lib/signoff/db-types";
import { INTERVENTION_LEVEL_TYPES_TABLE } from "@/lib/intervention-levels/types";
import { buildActivityFlow, flowPosition, type FlowLevel, type StageState } from "@/lib/itps/flow";
import { loadError } from "@/lib/errors/load-error";

/**
 * "Your next steps" for a dashboard: the few activities where it is this person's turn (or, for JAGS staff, where
 * somebody still has to be asked), each with where it sits in the order of sign-offs. Read-only and RLS-scoped; it
 * reuses the sign-off rows and the ordering rule the ITP page already shows.
 */

export type NextStepKind = "sign_off" | "notify";

export interface NextStepNotifyGroup {
  /** Activities where no party has been asked yet. */
  count: number;
  /** True when the read hit its row cap, so the real number may be higher. */
  approximate: boolean;
  /** The one ITP when they all belong to it, otherwise the ITP register. */
  href: string;
  itpCount: number;
}

export interface NextStepItem {
  /** activity_signoff_progress id */
  id: string;
  kind: NextStepKind;
  activity: string;
  itpNumber: string;
  projectName: string | null;
  /** Opens the ITP with this activity's side panel. */
  href: string;
  /** The activity's stages, for the small progress strip. */
  stages: { code: string; label: string; state: StageState; hasYou: boolean }[];
  /** "Step 2 of 3" and the plain sentence, when the viewer has a step on the activity. */
  position: { index: number; total: number; text: string } | null;
}

interface ProgressRow {
  id: string;
  itp_item_id: string;
  intervention: string;
  status: SignoffStatus;
  project_party_id: string;
  itp_items: {
    id: string;
    activity: string;
    itp_sections: { itps: { id: string; itp_number: string; projects: { name: string; organization_id: string } | null } | null } | null;
  } | null;
}

export async function loadNextSteps(
  supabase: SupabaseClient,
  opts: { partyIds: string[]; staff: boolean; limit?: number }
): Promise<{ items: NextStepItem[]; total: number; notify: NextStepNotifyGroup | null }> {
  const limit = opts.limit ?? 5;
  const select =
    "id, itp_item_id, intervention, status, project_party_id, itp_items(id, activity, itp_sections(itps(id, itp_number, projects(name, organization_id))))";

  // Rows where it is the viewer's turn: notified, on one of their parties. Staff: the JAGS party's own cells.
  let yours: ProgressRow[] = [];
  if (opts.partyIds.length > 0) {
    const { data, error } = await supabase
      .from(ACTIVITY_SIGNOFF_PROGRESS_TABLE)
      .select(select)
      .in("project_party_id", opts.partyIds)
      .eq("status", "notified")
      .order("notified_at", { ascending: true, nullsFirst: false })
      .limit(limit)
      .returns<ProgressRow[]>();
    if (error) throw loadError("your next steps", { error });
    yours = data ?? [];
  }

  // Staff also need to know where nobody has been asked yet (the Notify step is theirs).
  let toNotify: ProgressRow[] = [];
  if (opts.staff && yours.length < limit) {
    const { data, error } = await supabase
      .from(ACTIVITY_SIGNOFF_PROGRESS_TABLE)
      .select(select.replace("itp_items(", "itp_items!inner(").replace("itp_sections(", "itp_sections!inner(").replace("itps(", "itps!inner(status, "))
      .eq("status", "pending")
      // Nobody can be notified before the ITP is approved.
      .in("itp_items.itp_sections.itps.status", ["approved", "client_accepted"])
      .limit(60)
      .returns<ProgressRow[]>();
    if (error) throw loadError("the sign-offs to notify", { error });
    toNotify = data ?? [];
  }

  // One entry per activity: an activity with three pending parties is one next step, not three.
  const seen = new Set<string>();
  const allPicked: { row: ProgressRow; kind: NextStepKind }[] = [
    ...yours.map((row) => ({ row, kind: "sign_off" as const })),
    ...toNotify.map((row) => ({ row, kind: "notify" as const })),
  ].filter(({ row }) => (seen.has(row.itp_item_id) ? false : (seen.add(row.itp_item_id), true)));
  // Activities nobody has been asked about yet are one group, not a row each: the action is the same (open the ITP
  // and press Notify), so listing them one by one only buries the activities where somebody is waiting.
  const notifyRows = allPicked.filter((p) => p.kind === "notify").map((p) => p.row);
  const notifyItpIds = [...new Set(notifyRows.map((r) => r.itp_items?.itp_sections?.itps?.id).filter((x): x is string => !!x))];
  const notify: NextStepNotifyGroup | null =
    notifyRows.length === 0
      ? null
      : {
          count: notifyRows.length,
          approximate: toNotify.length >= 60,
          href: notifyItpIds.length === 1 ? `/inspect/itps/${notifyItpIds[0]}` : "/inspect/itps",
          itpCount: notifyItpIds.length,
        };
  const signOffPicked = allPicked.filter((p) => p.kind === "sign_off");
  const picked = signOffPicked.slice(0, limit);
  const distinctTotal = signOffPicked.length;
  if (picked.length === 0) return { items: [], total: 0, notify };

  // One batched read for the other parties on those activities, and for the level order of their organisations.
  const itemIds = [...new Set(picked.map((p) => p.row.itp_item_id))];
  const orgIds = [...new Set(picked.map((p) => p.row.itp_items?.itp_sections?.itps?.projects?.organization_id).filter((x): x is string => !!x))];
  const [{ data: allRows, error: rowsError }, { data: levelRows }, { data: orgRows }] = await Promise.all([
    supabase
      .from(ACTIVITY_SIGNOFF_PROGRESS_TABLE)
      .select("itp_item_id, intervention, status, project_party_id, project_parties(name)")
      .in("itp_item_id", itemIds)
      .returns<{ itp_item_id: string; intervention: string; status: SignoffStatus; project_party_id: string; project_parties: { name: string } | null }[]>(),
    supabase
      .from(INTERVENTION_LEVEL_TYPES_TABLE)
      .select("organization_id, code, label, sort_order, is_blocking")
      .in("organization_id", orgIds)
      .returns<(FlowLevel & { organization_id: string })[]>(),
    supabase.from("organizations").select("id, itp_sequencing_mode").in("id", orgIds).returns<{ id: string; itp_sequencing_mode: string }[]>(),
  ]);
  if (rowsError) throw loadError("the steps around your next steps", { error: rowsError });

  const yourParties = new Set(opts.partyIds);
  const items: NextStepItem[] = picked.map(({ row, kind }) => {
    const itp = row.itp_items?.itp_sections?.itps;
    const orgId = itp?.projects?.organization_id ?? "";
    const levels = (levelRows ?? []).filter((l) => l.organization_id === orgId);
    const strict = (orgRows ?? []).find((o) => o.id === orgId)?.itp_sequencing_mode === "strict";
    const stages = buildActivityFlow(
      (allRows ?? [])
        .filter((r) => r.itp_item_id === row.itp_item_id)
        .map((r) => ({
          partyId: r.project_party_id,
          partyName: r.project_parties?.name ?? "A party",
          intervention: r.intervention,
          status: r.status,
          isYou: yourParties.has(r.project_party_id),
        })),
      levels,
      strict
    );
    return {
      id: row.id,
      kind,
      activity: row.itp_items?.activity ?? "Activity",
      itpNumber: itp?.itp_number ?? "",
      projectName: itp?.projects?.name ?? null,
      href: itp ? `/inspect/itps/${itp.id}?activity=${row.itp_item_id}` : "/inspect/itps",
      stages: stages.map((s) => ({ code: s.code, label: s.label, state: s.state, hasYou: s.steps.some((st) => st.isYou) })),
      position: flowPosition(stages),
    };
  });
  return { items, total: distinctTotal, notify };
}
