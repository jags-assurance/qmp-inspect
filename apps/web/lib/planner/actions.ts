"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { recordAuditEvent } from "@/lib/audit/log";
import { loadAssigneeOptions, type AssigneeOption } from "@/lib/checklists/assignment-queries";
import { createNotification } from "@/lib/notifications/helpers";
import { fetchProjectTimeZone } from "@/lib/projects/timezone";
import { todayInTimeZone } from "@/lib/registers/status";
import { ACTIVITY_SIGNOFF_PROGRESS_TABLE } from "@/lib/signoff/db-types";
import { getNoticeChecksForActivity } from "@/lib/signoff/notice-check";
import { peopleByParty } from "@/lib/ncrs/recipients";
import { formatDay, visitDetails } from "@/lib/signoff/notice-text";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { dateChangeProblem } from "./logic";

export interface PlanDateState {
  error: string | null;
  message?: string;
}

interface Item {
  activity: string;
  planned_date: string | null;
  assigned_to_user_id: string | null;
  itp_sections: {
    itps: {
      id: string;
      itp_number: string;
      status: string;
      project_id: string;
      projects: { name: string; project_number: string; site_location: string | null; organization_id: string; status: string } | null;
    } | null;
  } | null;
}

/**
 * Moves the planned date of one activity. A date is planning, not content: the ITP keeps its revision and approval.
 * The activity history keeps who moved it, the old and new date and why, and everybody already asked to come is told.
 */
export async function changePlannedDateAction(_prev: PlanDateState, formData: FormData): Promise<PlanDateState> {
  const itemId = String(formData.get("itp_item_id") ?? "").trim();
  const from = String(formData.get("previous_date") ?? "").trim() || null;
  const to = String(formData.get("new_planned_date") ?? "").trim() || null;
  const reason = String(formData.get("date_reason") ?? "").trim();

  const session = await requireSession();
  if (!session.isJagsStaff) return { error: "Only JAGS staff can change a planned date." };
  const supabase = await createSupabaseServerClient();
  const { data: item } = await supabase
    .from("itp_items")
    .select("activity, planned_date, assigned_to_user_id, itp_sections(itps(id, itp_number, status, project_id, projects(name, project_number, site_location, organization_id, status)))")
    .eq("id", itemId)
    .maybeSingle<Item>();
  const itp = item?.itp_sections?.itps;
  const project = itp?.projects;
  if (!item || !itp || !project) return { error: "Activity not found, or you don't have access to it." };
  if (itp.status === "superseded" || itp.status === "withdrawn") return { error: `This ITP is ${itp.status}, so its dates can no longer change.` };
  if (project.status === "completed" || project.status === "cancelled") return { error: `This project is ${project.status}, so its dates can no longer change.` };
  if (item.planned_date !== from) return { error: "Somebody else changed this date a moment ago. Refresh the page and check it." };

  const today = todayInTimeZone(await fetchProjectTimeZone(supabase, itp.project_id)).toISOString().slice(0, 10);
  const problem = dateChangeProblem({ from, to, reason, today });
  if (problem) return { error: problem };

  let update = supabase.from("itp_items").update({ planned_date: to }).eq("id", itemId);
  update = from ? update.eq("planned_date", from) : update.is("planned_date", null);
  const { data: saved, error } = await update.select("id");
  if (error || !saved?.length) return { error: "The date was not saved. Refresh the page and try again." };

  await recordAuditEvent(supabase, {
    organizationId: project.organization_id,
    projectId: itp.project_id,
    entityType: "itp_item",
    entityId: itemId,
    action: "planned_date_changed",
    actorId: session.userId,
    summary: `Planned date of "${item.activity}" on ${itp.itp_number} ${from ? `moved from ${formatDay(from)}` : "set"} to ${to ? formatDay(to) : "no date"}${reason ? `: ${reason}` : ""}`,
    changes: { planned_date: { from, to }, reason: reason || null },
  });

  let told = 0;
  let notice = "";
  try {
    const { data: waiting } = await supabase
      .from(ACTIVITY_SIGNOFF_PROGRESS_TABLE)
      .select("project_party_id")
      .eq("itp_item_id", itemId)
      .eq("status", "notified")
      .returns<{ project_party_id: string }[]>();
    const asked = await peopleByParty(supabase, (waiting ?? []).map((w) => w.project_party_id));
    const people = new Set([item.assigned_to_user_id, ...[...asked.values()].flat()].filter((x): x is string => !!x && x !== session.userId));
    const body = [visitDetails({ itpNumber: itp.itp_number, activity: item.activity, plannedDate: to, project }), from ? `Before: ${formatDay(from)}` : null, reason ? `Reason: ${reason}` : null].filter(Boolean).join("\n");
    const sent = await Promise.all(
      [...people].map((recipientUserId) =>
        createNotification(supabase, {
          organizationId: project.organization_id,
          projectId: itp.project_id,
          recipientUserId,
          title: from ? "Planned date changed" : "Planned date set",
          body,
          link: `/inspect/itps/${itp.id}?activity=${itemId}`,
        })
      )
    );
    told = sent.filter(Boolean).length;
    const checks = await getNoticeChecksForActivity(supabase, { itpItemId: itemId, projectId: itp.project_id, organizationId: project.organization_id });
    notice = [...new Set(checks.filter((c) => c.status === "short_notice").map((c) => c.message))].join(" ");
  } catch {
    // The date is saved; telling people is best-effort, as everywhere else.
  }

  revalidatePath("/inspect/planner");
  revalidatePath("/inspect/start-work");
  revalidatePath(`/inspect/itps/${itp.id}`);
  return {
    error: null,
    message: [to ? `Saved: ${formatDay(to)}.` : "Saved: no planned date.", told === 1 ? "1 person was told." : told > 1 ? `${told} people were told.` : "", notice].filter(Boolean).join(" "),
  };
}

/** Who one activity can be given to. Read only when the panel opens, so the page itself stays quick. */
export async function loadPlanPeopleAction(itemId: string): Promise<AssigneeOption[]> {
  const session = await requireSession();
  if (!session.isJagsStaff) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("itp_items")
    .select("itp_sections(itps(project_id, projects(organization_id)))")
    .eq("id", itemId)
    .maybeSingle<{ itp_sections: { itps: { project_id: string; projects: { organization_id: string } | null } | null } | null }>();
  const itp = data?.itp_sections?.itps;
  if (!itp?.projects) return [];
  return loadAssigneeOptions(supabase, { itpItemId: itemId, projectId: itp.project_id, organizationId: itp.projects.organization_id });
}
