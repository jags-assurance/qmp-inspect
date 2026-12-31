import { isAdminStaff, type SessionContext } from "@/lib/auth/session";
import { loadNextSteps } from "@/lib/dashboard/next-steps";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { untypedFrom, untypedRpc } from "@/lib/supabase/untyped";
import { getActiveProjectId } from "@/lib/projects/active-project-server";
import { buildJourney, type JourneyFacts, type JourneyRole } from "./steps";

type CountResult = PromiseLike<{ count: number | null; error: unknown }>;
/** A count that never breaks the page: a failed query reads as 0 and the step simply shows as not done. */
async function nCount(q: CountResult, miss: { count: number }): Promise<number> {
  try {
    const r = await q;
    if (r.error) miss.count++;
    return r.error ? 0 : (r.count ?? 0);
  } catch {
    miss.count++;
    return 0;
  }
}

/** Where one project stands, for the Workflow page and the guide. Null when the organisations could not be read. */
export async function loadJourney(session: SessionContext, sp: { org?: string; project?: string }) {
  const supabase = await createSupabaseServerClient();

  const admin = isAdminStaff(session);
  // The organisation list (admins) and the login's own parties (everyone else) don't depend on each other.
  const [{ data: orgs, error: orgsError }, { data: ownParties }, activeId] = await Promise.all([
    admin
    ? supabase
        .from("organizations")
        .select("id, name")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(200)
        .returns<{ id: string; name: string }[]>()
    : { data: [] as { id: string; name: string }[], error: null },
    admin
      ? { data: [] as { id: string; party_type: string }[] }
      : supabase.from("project_parties").select("id, party_type").eq("user_id", session.userId).returns<{ id: string; party_type: string }[]>(),
    getActiveProjectId(),
  ]);
  const orgList = orgs ?? [];
  if (admin && orgsError) return null;
  // The project chosen in the header may belong to another organisation than the newest one: follow the project.
  const wanted = sp.project ?? activeId;
  const { data: chosen } = admin && !sp.org && wanted
    ? await supabase.from("projects").select("organization_id").eq("id", wanted).maybeSingle<{ organization_id: string }>()
    : { data: null };
  const org = orgList.find((o) => o.id === (sp.org ?? chosen?.organization_id)) ?? orgList[0] ?? null;

  type ProjRow = { id: string; project_number: string; name: string; status: string; allow_contractor_itp_creation: boolean; allow_client_itp_creation: boolean };
  let projQuery = supabase
    .from("projects")
    .select("id, project_number, name, status, allow_contractor_itp_creation, allow_client_itp_creation")
    .order("created_at", { ascending: false })
    .limit(200);
  if (admin && org) projQuery = projQuery.eq("organization_id", org.id);
  const { data: projs } = admin && !org ? { data: [] as ProjRow[] } : await projQuery.returns<ProjRow[]>();
  const projectList = projs ?? [];

  // Which journey this login follows.
  const partyIds = (ownParties ?? []).map((p) => p.id);
  const role: JourneyRole = admin
    ? "admin"
    : session.isJagsStaff
      ? "engineer"
      : session.grants.some((g) => g.role === "client")
        ? "client"
        : ownParties?.[0]?.party_type === "tpi_lab"
          ? "tpi"
          : "contractor";
  const project = projectList.find((p) => p.id === sp.project) ?? projectList.find((p) => p.id === activeId) ?? projectList[0] ?? null;
  const pid = project?.id ?? null;
  // Reads that failed (a slow database) read as 0; count them so the page can say so instead of showing a step as not done.
  const miss = { count: 0 };
  const n = (q: CountResult) => nCount(q, miss);
  const none = Promise.resolve({ count: 0, error: null });
  const head = { count: "exact", head: true } as const;
  const q = (table: string) => untypedFrom(supabase, table).select("id", head);

  // One database call for all the counts when the function exists (migration 20261214000100); otherwise the
  // separate count queries below do the same job.
  const rpcRes = org || pid ? await untypedRpc(supabase, "journey_facts", { p_org_id: org?.id ?? null, p_project_id: pid }) : null;
  const jfRaw = rpcRes && !rpcRes.error && rpcRes.data && typeof rpcRes.data === "object" ? (rpcRes.data as Record<string, number>) : null;
  // Only trust the function when it counts inspections per checklist (version 2); older copies over-count re-inspections.
  const jf = jfRaw && jfRaw.v === 2 ? jfRaw : null;
  const booksQuery = pid
    ? supabase.from("data_books").select("id, status").eq("project_id", pid).returns<{ id: string; status: string }[]>()
    : Promise.resolve({ data: [] as { id: string; status: string }[] });
  const pendingQuery = role === "admin" ? null : loadNextSteps(supabase, { partyIds, staff: session.isJagsStaff, limit: 1 }).catch(() => null);

  const [
    numbering, teams, parties, vault, calib, mat, weld, pers, itps, approved, inspections, ncrs, punch, irns, books,
    itpDraft, itpAwaitingClient, inProgress, passed, checklists, noLogin, signoffAll, signoffOpen, activities, pending,
  ] = jf
    ? await Promise.all([
        jf.numbering ?? 0, jf.teams ?? 0, jf.parties ?? 0, jf.vault ?? 0, jf.calibration ?? 0, jf.material ?? 0, jf.welder ?? 0, jf.personnel ?? 0,
        jf.itps ?? 0, jf.itps_approved ?? 0, jf.inspections_done ?? 0, jf.ncrs_open ?? 0, jf.punch_open ?? 0, jf.irns ?? 0, booksQuery,
        jf.itps_draft ?? 0, jf.itps_awaiting_client ?? 0, jf.inspections_open ?? 0, jf.inspections_pass ?? 0, jf.checklists ?? 0,
        jf.parties_no_login ?? 0, jf.signoff_total ?? 0, jf.signoff_open ?? 0, jf.activities ?? 0, pendingQuery,
      ])
    : await Promise.all([
    admin && org ? n(untypedFrom(supabase, "numbering_configs").select("id", head).eq("organization_id", org.id)) : none.then((r) => r.count),
    admin ? n(untypedFrom(supabase, "teams").select("id", head)) : 0,
    pid ? n(q("project_parties").eq("project_id", pid)) : 0,
    pid ? n(untypedFrom(supabase, "vault_documents").select("id, vault_folders!inner(project_id)", head).eq("vault_folders.project_id", pid)) : 0,
    pid ? n(q("calibration_register").eq("project_id", pid)) : 0,
    pid ? n(q("material_register").eq("project_id", pid)) : 0,
    pid ? n(q("welder_qualification_register").eq("project_id", pid)) : 0,
    pid ? n(q("personnel_certifications").eq("project_id", pid)) : 0,
    pid ? n(q("itps").eq("project_id", pid)) : 0,
    pid ? n(q("itps").eq("project_id", pid).in("status", ["approved", "client_accepted"])) : 0,
    pid
      ? Promise.resolve(untypedFrom(supabase, "inspection_records").select("itp_item_id").eq("project_id", pid).not("overall_result", "is", null).limit(5000)).then((r) => {
          if (r.error) {
            miss.count++;
            return 0;
          }
          return new Set(((r.data ?? []) as { itp_item_id: string }[]).map((x) => x.itp_item_id)).size;
        })
      : 0,
    pid ? n(q("ncrs").eq("project_id", pid).neq("status", "closed")) : 0,
    pid ? n(q("punch_list_items").eq("project_id", pid).eq("status", "open")) : 0,
    pid ? n(untypedFrom(supabase, "irns").select("id, inspection_records!inner(project_id)", head).eq("inspection_records.project_id", pid)) : 0,
    pid
      ? supabase.from("data_books").select("id, status").eq("project_id", pid).returns<{ id: string; status: string }[]>()
      : Promise.resolve({ data: [] as { id: string; status: string }[] }),
    pid ? n(q("itps").eq("project_id", pid).eq("status", "draft")) : 0,
    pid ? n(q("itps").eq("project_id", pid).eq("status", "approved")) : 0,
    pid ? n(q("inspection_records").eq("project_id", pid).is("overall_result", null)) : 0,
    pid ? n(q("inspection_records").eq("project_id", pid).eq("overall_result", "pass")) : 0,
    pid ? n(untypedFrom(supabase, "checklist_templates").select("id, itp_items!inner(itp_sections!inner(itps!inner(project_id)))", head).eq("itp_items.itp_sections.itps.project_id", pid)) : 0,
    pid ? n(q("project_parties").eq("project_id", pid).is("user_id", null)) : 0,
    pid ? n(untypedFrom(supabase, "activity_signoff_progress").select("id, itp_items!inner(itp_sections!inner(itps!inner(project_id)))", head).eq("itp_items.itp_sections.itps.project_id", pid)) : 0,
    pid ? n(untypedFrom(supabase, "activity_signoff_progress").select("id, itp_items!inner(itp_sections!inner(itps!inner(project_id)))", head).eq("itp_items.itp_sections.itps.project_id", pid).in("status", ["pending", "notified"])) : 0,
    pid ? n(untypedFrom(supabase, "itp_items").select("id, itp_sections!inner(itps!inner(project_id))", head).eq("itp_sections.itps.project_id", pid)) : 0,
    role === "admin" ? null : loadNextSteps(supabase, { partyIds, staff: session.isJagsStaff, limit: 1 }).catch(() => null),
  ]);
  const bookRows = books.data ?? [];
  const bookStatus: JourneyFacts["dataBookStatus"] = bookRows.some((b) => b.status === "issued")
    ? "issued"
    : bookRows.some((b) => b.status === "compiled")
      ? "compiled"
      : bookRows.length
        ? "draft"
        : "none";
  const [{ data: certs }, { data: firstApproved }] = await Promise.all([
    bookRows.length
      ? supabase
          .from("handover_certificates")
          .select("acknowledged_at")
          .in("data_book_id", bookRows.map((b) => b.id))
          .returns<{ acknowledged_at: string | null }[]>()
      : { data: [] as { acknowledged_at: string | null }[] },
    pid && approved > 0
      ? supabase
          .from("itps")
          .select("id")
          .eq("project_id", pid)
          .in("status", ["approved", "client_accepted"])
          .order("created_at")
          .limit(1)
          .maybeSingle<{ id: string }>()
      : { data: null },
  ]);
  const handoverIssued = (certs ?? []).length > 0;
  const handoverAcknowledged = (certs ?? []).some((c) => c.acknowledged_at);
  const firstApprovedItpId: string | null = firstApproved?.id ?? null;

  const facts: JourneyFacts = {
    organisationId: org?.id ?? null,
    projectId: pid,
    hasNumbering: numbering > 0,
    teamCount: teams,
    projectCount: projectList.length,
    partyCount: parties,
    vaultDocCount: vault,
    registerCount: calib + mat + weld + pers,
    itpTotal: itps,
    itpActivityCount: activities,
    itpApproved: approved,
    firstApprovedItpId,
    inspectionCount: inspections,
    openNcrCount: ncrs,
    openPunchCount: punch,
    irnCount: irns,
    dataBookStatus: bookStatus,
    handoverIssued,
    handoverAcknowledged,
    projectCompleted: project?.status === "completed",
    inspectionsPassed: passed,
    checklistTotal: checklists,
    partiesWithoutLogin: noLogin,
    signoffTotal: signoffAll,
    signoffOutstanding: signoffOpen,
    pendingSignoffs: pending?.total ?? 0,
    firstSignoffHref: pending?.items[0]?.href ?? null,
    itpDraft,
    // A completed project is closed to changes, so nothing is waiting for acceptance any more.
    itpAwaitingClient: project?.status === "completed" ? 0 : itpAwaitingClient,
    inspectionsInProgress: inProgress,
    canCreateItp: role === "client" ? !!project?.allow_client_itp_creation : !!project?.allow_contractor_itp_creation,
  };
  return { admin, role, orgList, org, projectList, project, steps: buildJourney(facts, role), missed: miss.count };
}
