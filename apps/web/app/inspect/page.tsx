import { PROJECT_PARTY_MEMBERS_TABLE } from "@/lib/projects/party-access-types";
import { cookies } from "next/headers";
import { activityHref } from "@/lib/audit/activity-href";
import { WhatNextCard } from "./what-next-card";
import { requireSession, isAdminStaff } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
type UntypedRpc = { rpc(fn: string): PromiseLike<{ data: unknown; error: { message: string } | null }> };
import { sumOpenNcrs, type OpenNcrProjectRow } from "@/lib/kpis/aggregates";
import {
  ACTIVITY_SIGNOFF_PROGRESS_TABLE,
  type ActivitySignoffProgressRow,
} from "@/lib/signoff/db-types";
import { ITP_MASTER_PROPOSALS_TABLE } from "@/lib/itp-master/types";
import { AUDIT_LOG_TABLE } from "@/lib/audit/types";
import { INTERVENTION_LEVEL_TYPES_TABLE, type InterventionLevelTypeRow } from "@/lib/intervention-levels/types";
import { STANDALONE_ASSIGNMENTS } from "@/lib/standalone/types";
import { PUNCH_LIST_ITEMS_TABLE } from "@/lib/punch-list/types";
import type { AssignmentType, AssignmentStatus } from "@/lib/standalone/actions";
import { ExternalPartyDashboard, type SignoffQueueRow } from "./external-party-dashboard";
import { InspectorDashboard, type OverdueHoldRow } from "./inspector-dashboard";
import { loadMyParties } from "@/lib/projects/my-parties";
import { Suspense } from "react";
import { ExpiringClearancesCard } from "@/components/domain/expiring-clearances-card";
import { AdminDashboard } from "./admin-dashboard";
import { NextStepsCard } from "./next-steps-card";
import { WorkListCard } from "./work-list-card";
import { ProjectStepsCard } from "./project-steps-card";
import { loadNextSteps } from "@/lib/dashboard/next-steps";
import { getOverdueHoldPoints, OverdueHoldsCard, OverdueHoldsTile } from "./admin-overdue-holds";
import { WatchlistSkeleton } from "@/components/ui/watchlist";
import { StatTile } from "@/components/ui/stat-tile";
import type { OrgHealth } from "@/lib/dashboard/widgets";
import { planDashboardQueries } from "@/lib/dashboard/query-plan";
import { getTranslator } from "@/lib/i18n/server";
import { loaded, loadError } from "@/lib/errors/load-error";

interface PendingSignoffRow {
  id: string;
  itp_item_id: ActivitySignoffProgressRow["itp_item_id"];
  intervention: ActivitySignoffProgressRow["intervention"];
  status: ActivitySignoffProgressRow["status"];
  notified_at: ActivitySignoffProgressRow["notified_at"];
  itp_items: {
    activity: string;
    itp_sections: {
      itps: { id: string; itp_number: string; title: string } | null;
    } | null;
  } | null;
}

// Small relative-time label ("18 min ago", "3 hrs ago", "Yesterday") computed from a real
// timestamp already on the row (notified_at) — no fabricated data.
function timeAgo(iso: string | null): string | null {
  if (!iso) return null;
  const diffMs = Date.now() - new Date(iso).getTime();
  if (diffMs < 0) return "just now";
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

/** Holds the list's place while it loads, so the page does not jump. */
function WorkListSkeleton() {
  return <div aria-hidden="true" className="h-56 animate-pulse rounded-lg border border-border bg-surface motion-reduce:animate-none" />;
}

async function AdminWorkList({ proposals }: { proposals: number }) {
  const holds = await getOverdueHoldPoints();
  return <WorkListCard holds={{ count: holds.length, oldestDays: Math.max(0, ...holds.map((h) => h.daysOpen)) }} proposals={proposals} />;
}

/**
 * One route, three real dashboards: every query below is computed once (RLS already scopes what
 * comes back per login), then handed to whichever role-specific view actually matches the session
 * — ExternalPartyDashboard (client/subcontractor/main contractor/TPI-lab), InspectorDashboard, or
 * the JAGS Admin view still rendered inline below. Each was designed against its own UI reference
 * screen rather than sharing one generic layout, so they're built and reviewed one at a time.
 */
export default async function InspectDashboardPage() {
  const tl = await getTranslator();
  const session = await requireSession();
  const supabase = await createSupabaseServerClient();
  // Only the queries this login's own dashboard renders (see lib/dashboard/query-plan.ts).
  const plan = planDashboardQueries({ isJagsStaff: session.isJagsStaff, isAdmin: isAdminStaff(session) });
  const isInspector = session.isJagsStaff && !isAdminStaff(session);

  // Perf: the Admin queries below depend only on the session, not on anything the first batch
  // returns, so they start now — in the same round trip as that batch — instead of waiting for it
  // to finish. One fewer sequential stage on the Admin dashboard. They are awaited further down,
  // where their results are used.
  const adminBatchPromise = isAdminStaff(session)
    ? Promise.all([
      loaded(supabase
        .from(ITP_MASTER_PROPOSALS_TABLE)
        .select("id, proposed_action, proposed_title, created_at, itps(id, itp_number, title)", { count: "exact" })
        .eq("status", "pending")
        .order("created_at")
        .limit(5)
        .returns<PendingProposalRow[]>(), "the library proposals"),
      // Paged (PostgREST caps a plain select at 1000 rows) and strict: a failed page throws instead of
      // reading as "no projects".
      fetchAll<{ id: string; project_number: string; name: string; organization_id: string }>((from, to) =>
        supabase
          .from("projects")
          .select("id, project_number, name, organization_id")
          .eq("status", "active")
          .order("id")
          .range(from, to)
          .returns<{ id: string; project_number: string; name: string; organization_id: string }[]>()
      ).then((data) => ({ data })),
      // Open minor/major NCR counts per project (with the project's organisation) from ONE SQL
      // aggregate (kpi_open_ncrs_by_project, SECURITY INVOKER so RLS applies) instead of paging every
      // open NCR row into the web server. The visible list comes from the capped query right after.
      Promise.resolve((supabase as unknown as UntypedRpc).rpc("kpi_open_ncrs_by_project")).then((res) => {
        if (res.error) throw loadError("open NCR counts", { error: res.error });
        return { data: (res.data ?? []) as OpenNcrProjectRow[] };
      }),
      // The 8 most recent, with everything the list and its side panel show.
      loaded(supabase
        .from("ncrs")
        .select("id, ncr_number, severity, description, status, due_date, created_at, project_id, projects(project_number, name)")
        .neq("status", "closed")
        .neq("severity", "observation")
        .order("created_at", { ascending: false })
        .limit(8)
        .returns<
          {
            id: string;
            ncr_number: string;
            severity: "minor_ncr" | "major_ncr";
            description: string;
            status: string;
            due_date: string | null;
            created_at: string;
            project_id: string;
            projects: { project_number: string; name: string } | null;
          }[]
        >(), "the NCRs"),
      // Portfolio-wide "what's been happening" feed (new purpose: less page-hopping, more in one
      // place) — reuses the same audit_log rows every per-project Audit Log page already reads
      // (see app/inspect/projects/[projectId]/audit-log/page.tsx), just unscoped to one project and
      // capped to the most recent handful, so an Admin sees real recent events across every
      // organisation without visiting each project individually.
      supabase
        .from(AUDIT_LOG_TABLE)
        .select("id, summary, created_at, entity_type, entity_id, project_id, actor:users(full_name), projects(project_number, name)")
        .order("created_at", { ascending: false })
        .limit(8)
        .returns<
          {
            id: string;
            summary: string;
            created_at: string;
            entity_type: string;
            entity_id: string | null;
            project_id: string | null;
            actor: { full_name: string } | null;
            projects: { project_number: string; name: string } | null;
          }[]
        >(),
    ])
    : null;

  // Started early and awaited later: if an earlier read fails first, its own failure must not
  // surface as an unhandled rejection. The later await still sees it.
  adminBatchPromise?.catch(() => undefined);

  // These queries are mutually independent (none consumes another's result), so they're fired together
  // as a single Promise.all. Queries a role's dashboard never renders are skipped (plan above).
  const none = Promise.resolve({ data: null, count: null });
  const [
    { data: organizations },
    { count: activeProjects },
    { count: activeItps },
    { count: pendingInspections },
    { count: openNcrs },
    ownParties,
  ] = await Promise.all([
    plan.organizations ? loaded(supabase.from("organizations").select("id, name, engagement_mode").order("name"), "the organisation details") : none,
    loaded(supabase.from("projects").select("id", { count: "exact", head: true }).eq("status", "active"), "the project counts"),
    loaded(supabase.from("itps").select("id", { count: "exact", head: true }).in("status", ["approved", "client_accepted"]), "the ITPs"),
    loaded(supabase.from("inspection_records").select("id", { count: "exact", head: true }).is("overall_result", null), "the inspection counts"),
    // Round-table finding: this used to count open Observations (severity='observation') into the
    // "Open NCRs" stat card too — honest now that the NCR and Observation registers are shown as
    // two distinct registers elsewhere in this app (see observations/page.tsx's own header comment).
    // Staff do not run this: the Admin total is the length of the portfolio rows fetched above, and the
    // Inspector dashboard has no such tile.
    plan.openNcrCount
      ? loaded(supabase.from("ncrs").select("id", { count: "exact", head: true }).neq("status", "closed").neq("severity", "observation"), "the NCRs")
      : none,
    // The companies this person acts for, as the linked login or as a team member: what "awaiting your sign-off"
    // means for an external party. JAGS staff never render it.
    plan.ownParties ? loadMyParties(supabase, session.userId) : null,
  ]);

  // Round-table finding: an external party's dashboard had no direct path to a project's PDF/Excel
  // reports, data book or activity timeline — only the stat cards and sign-off queues above. Those
  // pages already exist and are already RLS-scoped to this party (see the project hub page's own
  // HubCards), they just weren't surfaced anywhere before the party drilled into a specific project.
  // Deduplicated by project_id since one party can be linked under more than one project_parties row.
  const myProjects = [
    ...new Map(
      (ownParties ?? [])
        .filter((p) => p.project_id && p.projects?.name)
        .map((p) => [p.project_id, { id: p.project_id, name: p.projects!.name }])
    ).values(),
  ];

  // This party's organisation's configured intervention levels (supabase/migrations/
  // 20260917090000_configurable_intervention_levels.sql) — used below to give ExternalPartyDashboard
  // real labels/tones for a custom level instead of the old hardcoded H/W/R/S maps. An external
  // party is scoped to one organisation in practice (same assumption ownParties[0].name already
  // makes for orgName below), so the first linked party's org is used.
  const ownOrgId = ownParties?.[0]?.projects?.organization_id ?? null;

  // Perf: everything an external party's dashboard needs beyond ownParties is independent of each
  // other (level types, own sign-off queue, client "awaiting acceptance", main-contractor review
  // chain) — they used to run as four sequential awaits. They're declared as loaders here and run
  // together in one Promise.all below, so the page waits for the slowest chain, not the sum.
  const loadOwnOrgLevelTypes = async () => {
    if (!ownOrgId) return [] as Pick<InterventionLevelTypeRow, "code" | "label" | "sort_order" | "is_blocking">[];
    const { data } = await supabase
      .from(INTERVENTION_LEVEL_TYPES_TABLE)
      .select("code, label, sort_order, is_blocking")
      .eq("organization_id", ownOrgId)
      .order("sort_order")
      .returns<Pick<InterventionLevelTypeRow, "code" | "label" | "sort_order" | "is_blocking">[]>();
    return data ?? [];
  };

  // Notified (asked to act now) first, then oldest notification first; the true total is counted
  // so "Needs your attention" is not capped at the 5 rows shown.
  const loadPendingSignoffs = async (): Promise<{ rows: PendingSignoffRow[]; total: number }> => {
    if (!ownParties || ownParties.length === 0) return { rows: [], total: 0 };
    const { data, count } = await loaded(supabase
      .from(ACTIVITY_SIGNOFF_PROGRESS_TABLE)
      .select("id, intervention, status, notified_at, itp_items(activity, itp_sections(itps(id, itp_number, title)))", {
        count: "exact",
      })
      .in(
        "project_party_id",
        ownParties.map((p) => p.id)
      )
      .in("status", ["pending", "notified"])
      .order("status", { ascending: false })
      .order("notified_at", { ascending: true, nullsFirst: false })
      .limit(5)
      .returns<PendingSignoffRow[]>(), "the sign-offs waiting for you");
    return { rows: data ?? [], total: count ?? (data ?? []).length };
  };

  // A client's own action isn't signing off an intervention grid cell (that's the contractor/
  // subcontractor/TPI's job) — it's the whole-ITP "Accept" step once JAGS has approved it. Only
  // meaningful for the party whose grant.role is literally 'client' (matches project_parties.party_type),
  // not every non-staff party.
  const isClientRole = !session.isJagsStaff && session.grants.some((g) => g.role === "client");
  const isMainContractorRole = !session.isJagsStaff && session.grants.some((g) => g.role === "main_contractor");
  type AwaitingAcceptanceRow = { id: string; itp_number: string; title: string; projects: { name: string } | null };
  const loadItpsAwaitingAcceptance = async (): Promise<{ rows: AwaitingAcceptanceRow[]; total: number }> => {
    if (!isClientRole) return { rows: [], total: 0 };
    // Only list ITPs this login can actually accept (mirrors canAccept on the ITP page and accept_itp()):
    // the chosen person when there is one, otherwise anyone in the client's team on the project.
    const [{ data: itps }, { data: myClientParties }, { data: myMemberships }] = await Promise.all([
      loaded(supabase
        .from("itps")
        .select("id, itp_number, title, project_id, assigned_acceptor_user_id, projects(name)")
        .eq("status", "approved")
        .order("created_at", { ascending: true })
        .returns<(AwaitingAcceptanceRow & { project_id: string; assigned_acceptor_user_id: string | null })[]>(), "the ITPs"),
      loaded(supabase
        .from("project_parties")
        .select("project_id")
        .eq("user_id", session.userId)
        .eq("party_type", "client")
        .eq("is_active", true)
        .returns<{ project_id: string }[]>(), "your project parties"),
      loaded(supabase
        .from(PROJECT_PARTY_MEMBERS_TABLE)
        .select("project_parties!inner(project_id, party_type, is_active)")
        .eq("user_id", session.userId)
        .eq("project_parties.party_type", "client")
        .eq("project_parties.is_active", true)
        .returns<{ project_parties: { project_id: string } }[]>(), "your team memberships"),
    ]);
    const myClientProjects = new Set([...(myClientParties ?? []).map((r) => r.project_id), ...(myMemberships ?? []).map((m) => m.project_parties.project_id)]);
    const acceptable = (itps ?? []).filter(
      (i) => myClientProjects.has(i.project_id) && (!i.assigned_acceptor_user_id || i.assigned_acceptor_user_id === session.userId)
    );
    return {
      rows: acceptable.slice(0, 5).map(({ id, itp_number, title, projects }) => ({ id, itp_number, title, projects })),
      total: acceptable.length,
    };
  };

  // Main Contractor "review subcontractor work" panel: a Main Contractor's real queue item is an
  // activity where a subcontractor has already done their part (signed off their own H/W/R/S cell)
  // but the Main Contractor's own cell on that SAME activity is still pending/notified — i.e. it's
  // genuinely their turn to review. There's no explicit "raised for review" state in the schema
  // beyond activity_signoff_progress's own status machine, so this is a simplification: it reads
  // "subcontractor signed_off + main_contractor pending/notified on the same itp_item" as "work
  // awaiting main contractor review," rather than modelling a dedicated review/handoff state. That
  // undercounts a case where a subcontractor party has no intervention row at all on the activity
  // (nothing to detect), and overcounts one where the two parties' sign-offs are unrelated in intent
  // but happen to land on the same activity — both acceptable given no richer state exists to query.
  const loadWorkAwaitingReview = async (): Promise<{ rows: PendingSignoffRow[]; total: number }> => {
    if (!isMainContractorRole) return { rows: [], total: 0 };
    const ownMcParties = (ownParties ?? []).filter((p) => p.party_type === "main_contractor");

    if (ownMcParties.length > 0) {
      const { data: mcPending } = await loaded(supabase
        .from(ACTIVITY_SIGNOFF_PROGRESS_TABLE)
        .select("id, itp_item_id, intervention, status, notified_at, itp_items(activity, itp_sections(itps(id, itp_number, title)))")
        .in(
          "project_party_id",
          ownMcParties.map((p) => p.id)
        )
        .in("status", ["pending", "notified"])
        .returns<PendingSignoffRow[]>(), "the sign-offs waiting for you");

      const itemIds = [...new Set((mcPending ?? []).map((r) => r.itp_item_id).filter(Boolean))];
      if (itemIds.length > 0) {
        // Subcontractor rows on the same activities that have already been signed off — the
        // "subcontractor raised/self-inspected the item" half of the filter.
        const { data: subSignedOff } = await loaded(supabase
          .from(ACTIVITY_SIGNOFF_PROGRESS_TABLE)
          .select("itp_item_id, project_party_id, status")
          .in("itp_item_id", itemIds)
          .eq("status", "signed_off")
          .returns<{ itp_item_id: string; project_party_id: string; status: string }[]>(), "the sign-offs waiting for you");

        const subPartyIds = [...new Set((subSignedOff ?? []).map((r) => r.project_party_id))];
        const { data: subPartyRows } = subPartyIds.length
          ? await loaded(supabase
              .from("project_parties")
              .select("id, party_type")
              .in("id", subPartyIds)
              .eq("party_type", "subcontractor")
              .returns<{ id: string; party_type: string }[]>(), "your project parties")
          : { data: [] as { id: string; party_type: string }[] };

        const subcontractorPartyIds = new Set((subPartyRows ?? []).map((p) => p.id));
        const itemsWithSubcontractorSignoff = new Set(
          (subSignedOff ?? []).filter((r) => subcontractorPartyIds.has(r.project_party_id)).map((r) => r.itp_item_id)
        );

        const ready = (mcPending ?? []).filter((row) => itemsWithSubcontractorSignoff.has(row.itp_item_id));
        return { rows: ready.slice(0, 5), total: ready.length };
      }
    }
    return { rows: [], total: 0 };
  };

  interface AssignedNcrRow {
    id: string;
    ncr_number: string;
    severity: "observation" | "minor_ncr" | "major_ncr";
    description: string;
    due_date: string | null;
    projects: { name: string } | null;
  }
  const loadNcrsAssignedToMe = async (): Promise<{ rows: AssignedNcrRow[]; total: number }> => {
    if (!plan.ncrsAssignedToMe) return { rows: [], total: 0 };
    // Mirrors the sign-off queue's own reasoning: a notification is how a party first hears about
    // an assigned NCR, but if it's missed or dismissed there was previously no dashboard path back
    // to it — only the aggregate "Open NCRs" count, which isn't actionable.
    const { data, count } = await loaded(supabase
      .from("ncrs" as never)
      .select("id, ncr_number, severity, description, due_date, projects(name)", { count: "exact" })
      .eq("assigned_to", session.userId)
      // Sent for verification: JAGS acts next, not this person.
      .not("status", "in", "(pending_verification,closed)")
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(5)
      .returns<AssignedNcrRow[]>(), "the NCRs");
    return { rows: data ?? [], total: count ?? (data ?? []).length };
  };

  // Punch items whose responsible party is one of this login's own parties and not yet closed: the
  // contractor/subcontractor's "punch assigned to me" (otherwise only reachable per project).
  interface AssignedPunchRow {
    id: string;
    project_id: string;
    description: string;
    due_date: string | null;
    status: string;
    projects: { name: string } | null;
  }
  const loadPunchAssignedToMe = async (): Promise<{ rows: AssignedPunchRow[]; total: number }> => {
    if (session.isJagsStaff || !ownParties || ownParties.length === 0) return { rows: [], total: 0 };
    const { data, count } = await loaded(supabase
      .from(PUNCH_LIST_ITEMS_TABLE)
      .select("id, project_id, description, due_date, status, projects(name)", { count: "exact" })
      .in(
        "responsible_party_id",
        ownParties.map((p) => p.id)
      )
      .not("status", "in", "(resolved,closed)")
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(5)
      .returns<AssignedPunchRow[]>(), "the punch items");
    return { rows: data ?? [], total: count ?? (data ?? []).length };
  };

  // A client login whose own organisation is self-/client-managed runs that org's settings — they
  // get an organisation-health widget leading their dashboard (lib/dashboard/widgets.ts). Only the
  // cheap RLS-scoped head counts below run, and only for that role.
  const loadOrgHealth = async (): Promise<{ managesOwnOrg: boolean; orgHealth: OrgHealth | null }> => {
    if (session.isJagsStaff || !ownOrgId) return { managesOwnOrg: false, orgHealth: null };
    const { data: ownOrg } = await loaded(supabase
      .from("organizations")
      .select("engagement_scope")
      .eq("id", ownOrgId)
      .maybeSingle<{ engagement_scope: string | null }>(), "the organisation details");
    const managesOwnOrg = ownOrg?.engagement_scope === "self_managed" || ownOrg?.engagement_scope === "client_managed";
    if (!managesOwnOrg) return { managesOwnOrg, orgHealth: null };
    const todayIso = new Date().toISOString().slice(0, 10);
    // ONE light parties query (active parties, with or without a login) instead of two head counts on the same table.
    const [{ count: activePartyCount }, { count: partiesWithLoginCount }, { count: openPunchItems }, { count: overdueNcrs }] = await Promise.all([
      loaded(supabase.from("project_parties").select("id", { count: "exact", head: true }).eq("is_active", true), "your project parties"),
      loaded(supabase.from("project_parties").select("id", { count: "exact", head: true }).eq("is_active", true).not("user_id", "is", null), "your project parties"),
      loaded(supabase.from("punch_list_items").select("id", { count: "exact", head: true }).neq("status", "closed"), "the punch counts"),
      loaded(supabase.from("ncrs").select("id", { count: "exact", head: true }).neq("status", "closed").neq("severity", "observation").lt("due_date", todayIso), "the NCRs"),
    ]);
    const activeParties = activePartyCount ?? 0;
    const partiesWithLogin = partiesWithLoginCount ?? 0;
    return {
      managesOwnOrg,
      orgHealth: {
        activeParties,
        partiesWithLogin,
        openPunchItems: openPunchItems ?? 0,
        overdueNcrs: overdueNcrs ?? 0,
      },
    };
  };

  const [
    ownOrgLevelTypes,
    pendingSignoffsResult,
    itpsAwaitingAcceptanceResult,
    workAwaitingReviewResult,
    ncrsAssignedToMeResult,
    punchAssignedToMeResult,
    orgHealthResult,
  ] = await Promise.all([
    loadOwnOrgLevelTypes(),
    loadPendingSignoffs(),
    loadItpsAwaitingAcceptance(),
    loadWorkAwaitingReview(),
    loadNcrsAssignedToMe(),
    loadPunchAssignedToMe(),
    loadOrgHealth(),
  ]);
  const pendingSignoffs = pendingSignoffsResult.rows;
  const itpsAwaitingAcceptance = itpsAwaitingAcceptanceResult.rows;
  const workAwaitingReview = workAwaitingReviewResult.rows;
  const ncrsAssignedToMe = ncrsAssignedToMeResult.rows;
  const punchAssignedToMe = punchAssignedToMeResult.rows;
  const { managesOwnOrg, orgHealth } = orgHealthResult;

  // An Admin's own queue item: proposals to the Tier-1 library waiting on their decision (an
  // Inspector can submit one, per lib/itp-master/actions.ts, but only an Admin can approve it).
  // Real fields (title, source ITP, date), the same join pattern as the proposals review page
  // itself — not just a count, so the dashboard panel is actually useful without a click-through.
  interface PendingProposalRow {
    id: string;
    proposed_action: "new_template" | "update_existing";
    proposed_title: string | null;
    created_at: string;
    itps: { id: string; itp_number: string; title: string } | null;
  }
  let pendingProposals: PendingProposalRow[] = [];
  let pendingProposalTotal = 0;
  let orgPortfolio: {
    id: string;
    name: string;
    engagementMode: string;
    activeProjects: number;
    openNcrs: number;
    projects: { id: string; projectNumber: string; name: string; openNcrs: number }[];
  }[] = [];
  let recentActivity: {
    id: string;
    summary: string;
    actorName: string | null;
    projectLabel: string | null;
    createdAt: string;
    href: string | null;
  }[] = [];
  let openNcrItems: {
    id: string;
    ncrNumber: string;
    severity: "minor_ncr" | "major_ncr";
    createdAt: string;
    projectLabel: string;
    description: string;
    dueDate: string | null;
    status: string;
  }[] = [];
  let openNcrTotal = 0;
  if (isAdminStaff(session)) {
    const [{ data: proposals, count: proposalCount }, { data: activeProjectRows }, { data: openNcrRows }, { data: openNcrListRows }, { data: activityRows }] =
      await adminBatchPromise!;
    pendingProposals = proposals ?? [];
    pendingProposalTotal = proposalCount ?? pendingProposals.length;
    const openNcrSums = sumOpenNcrs(openNcrRows ?? []);
    openNcrTotal = openNcrs ?? openNcrSums.total;
    // The real list behind the "Open NCRs" KPI tile (new purpose: less page-hopping) — same rows
    // the org-portfolio aggregation below already fetched, just kept in full instead of only
    // counted, so the tile can expand inline to the actual NCRs instead of only a number.
    openNcrItems = (openNcrListRows ?? [])
      .map((row) => ({
        id: row.id,
        ncrNumber: row.ncr_number,
        severity: row.severity,
        createdAt: row.created_at,
        description: row.description,
        dueDate: row.due_date,
        status: row.status,
        projectLabel: row.projects ? `${row.projects.project_number} — ${row.projects.name}` : "—",
      }));
    // Some audit summaries were written with a raw user id baked in ("access revoked from
    // bf24ffc2-…"), which reads as noise on a dashboard. Resolve any id in the visible rows to that
    // person's name in one lookup; an id we can't resolve becomes "a user" rather than a UUID.
    const UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
    const mentionedIds = [...new Set((activityRows ?? []).flatMap((row) => row.summary.match(UUID_PATTERN) ?? []))];
    const { data: mentionedUsers } = mentionedIds.length
      ? await supabase.from("users").select("id, full_name").in("id", mentionedIds).returns<{ id: string; full_name: string }[]>()
      : { data: [] as { id: string; full_name: string }[] };
    const nameById = new Map((mentionedUsers ?? []).map((u) => [u.id.toLowerCase(), u.full_name]));
    const humanise = (text: string) => text.replace(UUID_PATTERN, (id) => nameById.get(id.toLowerCase()) ?? "a user");
    recentActivity = (activityRows ?? []).map((row) => ({
      id: row.id,
      summary: humanise(row.summary),
      actorName: row.actor?.full_name ?? null,
      projectLabel: row.projects ? `${row.projects.project_number} — ${row.projects.name}` : null,
      createdAt: row.created_at,
      href: activityHref(row.entity_type, row.entity_id, row.project_id),
    }));

    // Per-org portfolio counts: no GROUP BY over PostgREST, so counted client-side from the raw
    // rows above — fine at this scale (a handful of orgs/projects), and still two real, RLS-scoped
    // queries rather than one per organisation.
    const projectsByOrg = new Map<string, { id: string; project_number: string; name: string }[]>();
    for (const row of activeProjectRows ?? []) {
      const list = projectsByOrg.get(row.organization_id) ?? [];
      list.push({ id: row.id, project_number: row.project_number, name: row.name });
      projectsByOrg.set(row.organization_id, list);
    }
    const openNcrsByOrg = openNcrSums.byOrg;
    const openNcrsByProject = openNcrSums.byProject;
    orgPortfolio = (organizations ?? []).map((org) => {
      const projects = projectsByOrg.get(org.id) ?? [];
      return {
        id: org.id,
        name: org.name,
        engagementMode: org.engagement_mode,
        activeProjects: projects.length,
        openNcrs: openNcrsByOrg.get(org.id) ?? 0,
        // Redesign (less page-hopping, same philosophy as the NCR/Observations/Punch-List
        // workspaces): lets "Your organisations" expand a row inline to its real project list
        // instead of every click navigating to /inspect/projects?org=X.
        projects: projects
          .map((p) => ({ id: p.id, projectNumber: p.project_number, name: p.name, openNcrs: openNcrsByProject.get(p.id) ?? 0 }))
          .sort((a, b) => a.projectNumber.localeCompare(b.projectNumber)),
      };
    });
  }

  const today = new Date();
  let overdueHoldPoints = 0;
  let oldestHoldPointDays = 0;
  let overdueHoldItems: OverdueHoldRow[] = [];

  // Standalone/FAT assignments are real field work items just like checklists, but they live in
  // their own table with their own status machine (draft -> completed, see lib/standalone/actions.ts),
  // so they can't be folded into the checklist query above. Scoped the same way as everything else
  // on this page: no explicit project/user filter, relying on has_project_access RLS (mirrors
  // app/inspect/standalone/page.tsx's own listing query, which is unfiltered beyond an optional
  // project query-param).
  interface PendingStandaloneAssignmentRow {
    id: string;
    assignmentNumber: string;
    assignmentType: AssignmentType;
    equipmentDescription: string;
    status: AssignmentStatus;
    updatedAt: string;
    projectName: string;
  }
  let pendingStandaloneAssignments: PendingStandaloneAssignmentRow[] = [];
  if (isInspector) {
    interface StandaloneAssignmentRow {
      id: string;
      assignment_number: string;
      assignment_type: AssignmentType;
      equipment_description: string;
      status: AssignmentStatus;
      updated_at: string;
      projects: { name: string } | null;
    }
    const loadStandaloneAssignments = () =>
      loaded(supabase
        .from(STANDALONE_ASSIGNMENTS)
        .select("id, assignment_number, assignment_type, equipment_description, status, updated_at, projects(name)")
        .neq("status", "completed")
        .order("updated_at", { ascending: false })
        .limit(8)
        .returns<StandaloneAssignmentRow[]>(), "the standalone inspections");

    // "Overdue hold points": a blocking-level row notified but not signed off past its notice period.
    // One database function call (overdue_hold_points(), 20261002140000_overdue_hold_points_function
    // .sql) — the same list the Admin dashboard shows, which replaced a nested embed plus two
    // dependent lookups filtered here in JavaScript (~1.2s under row-level security, now ~12ms).
    const [{ data: standaloneAssignments }, holds] = await Promise.all([loadStandaloneAssignments(), getOverdueHoldPoints()]);
    overdueHoldPoints = holds.length;
    oldestHoldPointDays = Math.max(0, ...holds.map((h) => h.daysOpen));
    overdueHoldItems = [...holds].sort((a, b) => b.daysOpen - a.daysOpen).slice(0, 8);

    pendingStandaloneAssignments = (standaloneAssignments ?? []).map((a) => ({
      id: a.id,
      assignmentNumber: a.assignment_number,
      assignmentType: a.assignment_type,
      equipmentDescription: a.equipment_description,
      status: a.status,
      updatedAt: a.updated_at,
      projectName: a.projects?.name ?? "",
    }));
  }

  // ncrsAssignedToMe / managesOwnOrg / orgHealth are loaded concurrently with the other external-
  // party queries near the top of this function (see the Promise.all there) — nothing left to
  // await for them here.

  // Above the role's own dashboard, the same for everybody: what to do next.
  const topCards = (
    <Suspense fallback={null}>
      <WhatNextCard />
    </Suspense>
  );

  if (!session.isJagsStaff) {
    const toSignoffQueueRow = (row: PendingSignoffRow): SignoffQueueRow => {
      const itp = row.itp_items?.itp_sections?.itps;
      return {
        id: row.id,
        intervention: row.intervention,
        status: row.status,
        activity: row.itp_items?.activity ?? "Untitled activity",
        itpId: itp?.id ?? "",
        itpNumber: itp?.itp_number ?? "",
        itpTitle: itp?.title ?? "",
        when: timeAgo(row.notified_at),
      };
    };

    const steps = await loadNextSteps(supabase, { partyIds: (ownParties ?? []).map((p) => p.id), staff: false });
    const stepsRole = isClientRole ? "client" : isMainContractorRole ? "main_contractor" : (ownParties?.[0]?.party_type ?? "subcontractor");

    return (
      <ExternalPartyDashboard
        topCards={topCards}
        nextSteps={<NextStepsCard items={steps.items} total={steps.total} roleKey={stepsRole} />}
        shownSignoffIds={steps.items.map((i) => i.id)}
        clearancesWidget={
          <Suspense fallback={null}>
            <ExpiringClearancesCard />
          </Suspense>
        }
        // The grant role is the login's real role; the first linked party row is only a fallback
        // (a login linked to several parties used to show whichever happened to sort first — a
        // client login rendered as "Subcontractor" with another company's name).
        orgName={
          isClientRole
            ? ((organizations ?? []).find((o) => o.id === ownOrgId)?.name ?? ownParties?.[0]?.name ?? null)
            : ownParties && ownParties.length > 0
              ? ownParties[0].name
              : null
        }
        roleKey={
          isClientRole
            ? "client"
            : isMainContractorRole
              ? "main_contractor"
              : ownParties && ownParties.length > 0
                ? ownParties[0].party_type
                : null
        }
        today={today.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        activeProjects={activeProjects ?? 0}
        activeItps={activeItps ?? 0}
        pendingInspections={pendingInspections ?? 0}
        openNcrs={openNcrs ?? 0}
        myProjects={myProjects}
        itpsAwaitingAcceptance={itpsAwaitingAcceptance.map((itp) => ({
          id: itp.id,
          itpNumber: itp.itp_number,
          title: itp.title,
          projectName: itp.projects?.name ?? "",
        }))}
        workAwaitingReview={workAwaitingReview.map(toSignoffQueueRow)}
        pendingSignoffs={pendingSignoffs.map(toSignoffQueueRow)}
        levels={ownOrgLevelTypes ?? []}
        managesOwnOrg={managesOwnOrg}
        orgHealth={orgHealth}
        ncrsAssignedToMe={ncrsAssignedToMe.map((n) => ({
          id: n.id,
          ncrNumber: n.ncr_number,
          severity: n.severity,
          description: n.description,
          dueDate: n.due_date,
          projectName: n.projects?.name ?? "",
        }))}
        punchAssignedToMe={punchAssignedToMe.map((p) => ({
          id: p.id,
          projectId: p.project_id,
          description: p.description,
          dueDate: p.due_date,
          projectName: p.projects?.name ?? "",
        }))}
        totals={{
          acceptance: itpsAwaitingAcceptanceResult.total,
          review: workAwaitingReviewResult.total,
          signoffs: pendingSignoffsResult.total,
          ncrs: ncrsAssignedToMeResult.total,
          punch: punchAssignedToMeResult.total,
        }}
      />
    );
  }

  if (isInspector) {
    return (
      <InspectorDashboard
        workList={
          <Suspense fallback={<WorkListSkeleton />}>
            <WorkListCard
              holds={{ count: overdueHoldPoints, oldestDays: oldestHoldPointDays }}
              ncrs={ncrsAssignedToMe.map((n) => ({ id: n.id, ncrNumber: n.ncr_number, description: n.description, dueDate: n.due_date, projectName: n.projects?.name ?? "" }))}
              assignments={pendingStandaloneAssignments}
            />
          </Suspense>
        }
        projectSteps={
          <Suspense fallback={null}>
            <ProjectStepsCard />
          </Suspense>
        }
        clearancesWidget={
          <Suspense fallback={null}>
            <ExpiringClearancesCard />
          </Suspense>
        }
        firstName={session.fullName.split(" ")[0] ?? session.fullName}
        today={today.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        activeProjects={activeProjects ?? 0}
        activeItps={activeItps ?? 0}
        pendingInspections={pendingInspections ?? 0}
        overdueHoldPoints={overdueHoldPoints}
        overdueHoldItems={overdueHoldItems}
      />
    );
  }

  // Only JAGS Admin reaches this point — external parties and Inspectors both returned their own
  // dedicated dashboard component above.
  return (
    <AdminDashboard
        workList={
          <Suspense fallback={<WorkListSkeleton />}>
            <AdminWorkList proposals={pendingProposalTotal} />
          </Suspense>
        }
        projectSteps={
          <Suspense fallback={null}>
            <ProjectStepsCard />
          </Suspense>
        }
        clearancesWidget={
          <Suspense fallback={null}>
            <ExpiringClearancesCard />
          </Suspense>
        }
      firstName={session.fullName.split(" ")[0] ?? session.fullName}
      today={today.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
      activeProjects={activeProjects ?? 0}
      activeItps={activeItps ?? 0}
      pendingInspections={pendingInspections ?? 0}
      openNcrTotal={openNcrTotal}
      pendingProposalTotal={pendingProposalTotal}
      pendingProposals={pendingProposals.map((p) => ({
        id: p.id,
        title:
          p.proposed_action === "new_template"
            ? `New template: ${p.proposed_title || p.itps?.title || "Untitled"}`
            : `Update existing template`,
        sourceItpId: p.itps?.id ?? null,
        sourceItpLabel: p.itps ? `${p.itps.itp_number} — ${p.itps.title}` : null,
        submittedOn: p.created_at,
      }))}
      orgPortfolio={orgPortfolio}
      recentActivity={recentActivity}
      openNcrItems={openNcrItems}
      overdueHoldsTile={
        <Suspense fallback={<StatTile label="Overdue hold points" value="…" tone="danger" />}>
          <OverdueHoldsTile />
        </Suspense>
      }
      overdueHoldsCard={
        <Suspense fallback={<WatchlistSkeleton title={tl("Overdue hold points")} />}>
          <OverdueHoldsCard />
        </Suspense>
      }
    />
  );
}
