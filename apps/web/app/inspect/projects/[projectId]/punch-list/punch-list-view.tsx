import { GuideMarker } from "@/components/domain/guide-marker";
import { PageHint } from "@/components/domain/guide-mode";
import { guideRole, punchGuideStep } from "@/lib/guide/processes";
import { notFound } from "next/navigation";
import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireSession, isAdminStaff } from "@/lib/auth/session";
import { hasPermission } from "@/lib/rbac/permissions";
import { PUNCH_LIST_ITEMS_TABLE } from "@/lib/punch-list/types";
import { AddPunchItemForm } from "./add-punch-item-form";
import { RecordWalkdownForm } from "./record-walkdown-form";
import { WalkdownsPanel } from "./walkdowns-panel";
import { fetchProjectTimeZone } from "@/lib/projects/timezone";
import { PunchListTable, type PunchListItemDisplayRow } from "./punch-list-table";
import { RealtimeRefresh } from "@/components/domain/realtime-refresh";
import { PageGuide } from "@/components/domain/page-guide";
import { userNames } from "@/lib/ncrs/recipients";
import { LoadMore } from "@/components/domain/load-more";
import { describeListWindow, hrefWithLimit, type ListLimitOptions } from "@/lib/pagination/list-limit";
import { StatusLegend } from "@/components/ui/status-legend";
import { countPunchByStatus, listHitCap } from "@/lib/projects/open-counts";
import { T } from "@/components/domain/t";
import { getTranslator } from "@/lib/i18n/server";
import { buttonVariants } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { loaded } from "@/lib/errors/load-error";

// Outstanding (open / resolved) items are always loaded — they block the Data Book and are the
// working set. Only the CLOSED history is windowed ("Load more"), newest first.
export const PUNCH_CLOSED_LIMITS: ListLimitOptions = { defaultLimit: 100, step: 100, max: 1000 };
const OUTSTANDING_CAP = 1000;
const PUNCH_COLUMNS =
  "id, description, source, location, due_date, status, closing_evidence, verification_notes, priority, photo_paths, closing_photo_paths, reopen_reason, reopen_count, responsible_party_id, source_ncr_id, source_inspection_record_id, source_standalone_assignment_id, resolved_by, resolved_at, closed_by, closed_at, project_parties(name, user_id)";

type RawPunchRow = Omit<PunchListItemDisplayRow, "photo_urls" | "closing_photo_urls" | "resolved_by_name" | "closed_by_name">;

export async function PunchListView({
  projectId,
  embedded = false,
  closedLimit = PUNCH_CLOSED_LIMITS.defaultLimit,
  searchParams = {},
}: {
  projectId: string;
  embedded?: boolean;
  /** How many CLOSED items to load (`?limit=`, parsed by the page). */
  closedLimit?: number;
  /** The page's current query string, so "Load more" keeps ?tab= etc. */
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const tl = await getTranslator();
  const session = await requireSession();
  const supabase = await createSupabaseServerClient();

  // D-05: the permission check, the project row and every list query are independent, so they run
  // together instead of as a permission -> project -> lists waterfall. A missing project still 404s
  // below (its list queries just come back empty under RLS).
  const punch = () => supabase.from(PUNCH_LIST_ITEMS_TABLE);
  const projectTz = await fetchProjectTimeZone(supabase, projectId);
  const [
    canVerifyClose,
    { data: project },
    { data: outstanding },
    { data: closedRows },
    { count: closedTotal },
    { data: projectParties },
  ] =
    await Promise.all([
      isAdminStaff(session) ? Promise.resolve(true) : hasPermission(session.userId, "close_punch_item", projectId),
      loaded(supabase
        .from("projects")
        .select("id, name, project_number, organizations(name)")
        .eq("id", projectId)
        .maybeSingle<{ id: string; name: string; project_number: string; organizations: { name: string } | null }>(), "this project"),
      loaded(
        punch()
          .select(PUNCH_COLUMNS)
          .eq("project_id", projectId)
          .neq("status", "closed")
          .order("created_at", { ascending: false })
          .limit(OUTSTANDING_CAP)
          .returns<RawPunchRow[]>(),
        "the punch list"
      ),
      loaded(
        punch()
          .select(PUNCH_COLUMNS)
          .eq("project_id", projectId)
          .eq("status", "closed")
          .order("created_at", { ascending: false })
          .limit(closedLimit)
          .returns<RawPunchRow[]>(),
        "the closed punch items"
      ),
      punch().select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("status", "closed"),
      supabase
        .from("project_parties")
        .select("id, name")
        .eq("project_id", projectId)
        .eq("is_active", true)
        .order("name"),
    ]);
  if (!project) notFound();
  const items = [...(outstanding ?? []), ...(closedRows ?? [])];
  const closedWindow = describeListWindow({
    limit: closedLimit,
    fetched: (closedRows ?? []).length,
    total: closedTotal ?? null,
    options: PUNCH_CLOSED_LIMITS,
  });

  // "Outstanding" for the Data Book blurb below means not yet truly closed — a 'resolved' item still
  // blocks compilation until someone independently verifies it (see readiness.ts's matching count).
  // The outstanding rows are already loaded above (every non-closed item, up to OUTSTANDING_CAP), so
  // open / resolved are counted from them instead of two more head-count queries; only if that list hit
  // its cap are the exact counts fetched.
  let openCount: number;
  let resolvedCount: number;
  if (listHitCap(outstanding, OUTSTANDING_CAP)) {
    const [{ count: openTotal }, { count: resolvedTotal }] = await Promise.all([
      loaded(punch().select("id", { count: "exact", head: true }).eq("project_id", projectId).neq("status", "closed"), "the punch list counts"),
      loaded(punch().select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("status", "resolved"), "the punch list counts"),
    ]);
    openCount = openTotal ?? 0;
    resolvedCount = resolvedTotal ?? 0;
  } else {
    const counted = countPunchByStatus(outstanding ?? []);
    openCount = counted.outstanding;
    resolvedCount = counted.resolved;
  }

  // ONE batched call signs every photo path of every item (bucket is private), then maps back.
  const allPaths = [...new Set((items ?? []).flatMap((i) => [...(i.photo_paths ?? []), ...(i.closing_photo_paths ?? [])]))];
  const urlByPath = new Map<string, string>();
  if (allPaths.length > 0) {
    const { data: signed } = await supabase.storage.from("inspection-evidence").createSignedUrls(allPaths, 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
  }
  const urlsFor = (paths: string[] | null) => (paths ?? []).map((p) => urlByPath.get(p)).filter((u): u is string => !!u);

  // Resolver / verifier names in one query.
  const userIds = [...new Set((items ?? []).flatMap((i) => [i.resolved_by, i.closed_by]).filter((u): u is string => !!u))];
  const nameById = new Map<string, string>();
  if (userIds.length > 0) {
    for (const [id, name] of await userNames(supabase, userIds)) nameById.set(id, name);
  }

  const rows: PunchListItemDisplayRow[] = (items ?? []).map((item) => ({
    ...item,
    photo_urls: urlsFor(item.photo_paths),
    closing_photo_urls: urlsFor(item.closing_photo_paths),
    resolved_by_name: item.resolved_by ? nameById.get(item.resolved_by) ?? null : null,
    closed_by_name: item.closed_by ? nameById.get(item.closed_by) ?? null : null,
  }));

  const reallyOpenCount = Math.max(0, openCount - resolvedCount);
  const loadMoreHref = closedWindow.next
    ? hrefWithLimit(embedded ? `/inspect/projects/${projectId}` : `/inspect/projects/${projectId}/punch-list`, embedded ? { ...searchParams, tab: "punch-list" } : searchParams, closedWindow.next)
    : null;

  const Heading = embedded ? "h2" : "h1";
  return (
    <div>
      <GuideMarker process="punch" step={rows.length === 0 ? null : punchGuideStep({ open: reallyOpenCount, resolved: resolvedCount }, guideRole(session, isAdminStaff(session)))} />
      <RealtimeRefresh table="punch_list_items" filter={`project_id=eq.${projectId}`} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Heading className="doc-id text-2xl font-semibold text-ink">{embedded ? "Punch list" : `${project.project_number} — Punch List`}</Heading>
            <PageGuide
              title={tl("Punch List — how this works")}
              points={[
                "Outstanding items across every source (NCRs, observations, walkdowns, manually added) — open, resolved and closed, all in one list.",
                "Two-step close, not a bare status flip: anyone with project access can mark an item Resolved (evidence of the fix required) — then a JAGS Admin, or someone specifically granted permission, independently verifies and closes it.",
                "The project's Data Book can't compile while any item here is open OR resolved-but-not-yet-verified, unless a JAGS Admin overrides it with a documented reason on the Data Book page.",
                "\"Record walkdown\" adds several items at once from a single site walkdown, rather than one at a time through the add form.",
              ]}
            />
          </div>
          <p className="mt-1 text-sm text-muted">
            {project.organizations?.name} · {project.name}. {openCount} <T>open item</T>{openCount === 1 ? "" : "s"}
          </p>
        </div>
        <Link
          href={`/inspect/projects/${projectId}/guide`}
          className={buttonVariants({ variant: "outline", size: "sm", className: "shrink-0" })}
        >
          <T>? Project Guide</T>
        </Link>
      </div>

      {openCount > 0 ? (
        <div role="status" className="mt-4 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-ink">
          <strong><T>Data Book blocked:</T></strong> {reallyOpenCount} <T>open,</T> {resolvedCount} <T>awaiting verification.</T>{" "}
          <Link href={`/inspect/projects/${projectId}/data-book`} className="inline-block font-medium text-burgundy hover:underline [@media(pointer:coarse)]:py-3">
            <T>Open Data Book</T>
          </Link>
        </div>
      ) : (
        <p role="status" className="mt-4 text-sm text-muted">
          <T>No outstanding punch items.</T>
        </p>
      )}

      <PageHint page="punch" className="mt-4" />
      <div className="mt-6 flex flex-wrap items-start gap-3">
        <Disclosure variant="card" summary={<T>+ Add a punch item</T>} defaultOpen={rows.length === 0} className="w-full">
          <AddPunchItemForm projectId={projectId} projectParties={projectParties ?? []} />
        </Disclosure>
        <RecordWalkdownForm projectId={projectId} projectParties={projectParties ?? []} />
      </div>

      <WalkdownsPanel projectId={projectId} />

      <Disclosure variant="pill" summary={<><T>Status legend</T></>} className="mt-6">
        <StatusLegend className="mt-2" />
</Disclosure>
      <div className="mt-2">
        <PunchListTable
          projectId={projectId}
          rows={rows}
          canVerifyClose={canVerifyClose}
          isAdmin={isAdminStaff(session)}
          currentUserId={session.userId}
          projectParties={projectParties ?? []}
          exportName={`${project.project_number}-punch-list`}
          timeZone={projectTz}
        />
        <LoadMore window={closedWindow} nextHref={loadMoreHref} noun="closed punch items" />
      </div>
    </div>
  );
}
