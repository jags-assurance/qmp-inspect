import type { SupabaseClient } from "@supabase/supabase-js";
import { AUDIT_LOG_TABLE } from "@/lib/audit/types";
import { activityHref } from "@/lib/audit/activity-href";
import { loadHabits, usualNext } from "./habits";
import { INSPECTION_RECORDS_TABLE } from "@/lib/checklists/db-types";
import { PUNCH_LIST_ITEMS_TABLE } from "@/lib/punch-list/types";

/**
 * "What to do next" on the dashboard. For JAGS staff: how many records wait for a review, an approval, a check or a
 * release. For everybody: the record they worked on last, and what they usually do next. The order follows the person's
 * own habits (user_recent_actions: action names and times only; the activity log until that table exists). Read-only and
 * access-scoped (RLS).
 */

export interface Todo {
  id: string;
  /** Activity-log record type this belongs to: how a person's habits move it up the list. */
  entity: string;
  count: number;
  /** The exact record when there is one, otherwise the list showing them. */
  href: string;
  text: string;
  action: string;
}

type Row = { id: string; project_id: string };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** `project=` (empty) shows every project, whatever the header selector says, so the list matches the count. */
const listHref = (base: string, rows: Row[], query: string) => {
  const projects = new Set(rows.map((r) => r.project_id));
  return `${base}?project=${projects.size === 1 ? rows[0].project_id : ""}${query}`;
};

export interface WaitingRows {
  /** Passed inspections with no review and no release note yet, oldest first. */
  toReview: Row[];
  /** Passed and approved inspections with no release note yet, oldest first. */
  toRelease: Row[];
  itps: Row[];
  ncrs: Row[];
  punch: Row[];
  rejectedHandovers: Row[];
  booksToIssue: Row[];
}

/** Nobody reviews an inspection they carried out (the review form refuses it), so it is not their next job. */
export const mayReview = (r: { inspector_id: string | null }, userId: string) => r.inspector_id !== userId;

/** Nobody approves an ITP they prepared or submitted, except an Admin (same rule as the Approve button). */
export const mayApprove = (r: { prepared_by: string | null; reviewed_by: string | null }, userId: string, isAdmin: boolean) =>
  isAdmin || (r.prepared_by !== userId && r.reviewed_by !== userId);

export function buildTodos(w: WaitingRows, isAdmin: boolean): Todo[] {
  const todos: (Todo | null)[] = [
    w.rejectedHandovers.length
      ? {
          id: "handover-rejected",
          entity: "handover_certificate",
          count: w.rejectedHandovers.length,
          href: `/inspect/projects/${w.rejectedHandovers[0].project_id}/data-book`,
          text: `${plural(w.rejectedHandovers.length, "handover was", "handovers were")} rejected by the client`,
          action: "Correct it",
        }
      : null,
    w.ncrs.length && isAdmin
      ? {
          id: "ncr-verify",
          entity: "ncr",
          count: w.ncrs.length,
          href: w.ncrs.length === 1 ? `/inspect/ncrs/${w.ncrs[0].id}` : listHref("/inspect/ncrs", w.ncrs, "&status=pending_verification"),
          text: `${plural(w.ncrs.length, "NCR needs", "NCRs need")} verification`,
          action: "Verify",
        }
      : null,
    w.punch.length && isAdmin
      ? {
          id: "punch-verify",
          entity: "punch_list_item",
          count: w.punch.length,
          href:
            w.punch.length === 1
              ? `/inspect/projects/${w.punch[0].project_id}/punch-list?item=${w.punch[0].id}`
              : `/inspect/projects/${w.punch[0].project_id}/punch-list?view=verify`,
          text: `${plural(w.punch.length, "punch item needs", "punch items need")} verification`,
          action: "Check the fix",
        }
      : null,
    w.itps.length
      ? {
          id: "itp-review",
          entity: "itp",
          count: w.itps.length,
          href: w.itps.length === 1 ? `/inspect/itps/${w.itps[0].id}` : listHref("/inspect/itps", w.itps, "&status=under_review"),
          text: `${plural(w.itps.length, "ITP is", "ITPs are")} waiting for approval`,
          action: "Review",
        }
      : null,
    w.toReview.length
      ? {
          id: "inspection-review",
          entity: "inspection_record",
          count: w.toReview.length,
          href: `/inspect/inspections/${w.toReview[0].id}`,
          text: `${plural(w.toReview.length, "inspection is", "inspections are")} waiting for review`,
          action: w.toReview.length === 1 ? "Review" : "Review the oldest",
        }
      : null,
    w.toRelease.length
      ? {
          id: "irn-issue",
          entity: "irn",
          count: w.toRelease.length,
          href: `/inspect/inspections/${w.toRelease[0].id}`,
          text: `${plural(w.toRelease.length, "approved inspection has", "approved inspections have")} no release note (IRN) yet`,
          action: w.toRelease.length === 1 ? "Issue it" : "Open the oldest",
        }
      : null,
    w.booksToIssue.length
      ? {
          id: "book-issue",
          entity: "data_book",
          count: w.booksToIssue.length,
          href: `/inspect/projects/${w.booksToIssue[0].project_id}/data-book`,
          text: `${plural(w.booksToIssue.length, "compiled Data Book is", "compiled Data Books are")} ready to hand over`,
          action: "Issue the handover",
        }
      : null,
  ];
  return todos.filter((t): t is Todo => t !== null);
}

/** Keeps the order above, but moves the kind of work this person does most to the top. Needs a real habit (3 or more). */
export function rankByHabit(todos: Todo[], recentEntities: string[]): { todos: Todo[]; usual: string | null } {
  const seen = new Map<string, number>();
  for (const e of recentEntities) seen.set(e, (seen.get(e) ?? 0) + 1);
  const score = (t: Todo) => {
    const n = seen.get(t.entity) ?? 0;
    return n >= 3 ? n : 0;
  };
  const ranked = todos.map((t, i) => ({ t, i })).sort((a, b) => score(b.t) - score(a.t) || a.i - b.i).map((x) => x.t);
  return { todos: ranked, usual: ranked[0] && score(ranked[0]) > 0 ? ranked[0].id : null };
}

export interface ActivityRow {
  entity_type: string;
  entity_id: string | null;
  project_id: string | null;
  action: string;
  summary: string;
}

/** Actions after which there is nothing to go back to. */
const FINISHED = /^(closed|withdrawn|deleted|draft_deleted|draft_discarded|issued|voided|signed_off|sign_in|sign_out|terms_accepted|superseded|removed|revoked)/;
const WORK = new Set(["itp", "ncr", "inspection_record", "punch_list_item", "standalone_assignment", "data_book"]);

/** The record this person was last working on, unless their last action on it finished it. */
export function lastWorkedOn(rows: ActivityRow[]): { summary: string; href: string } | null {
  const row = rows.find((r) => WORK.has(r.entity_type) && r.entity_id);
  if (!row || FINISHED.test(row.action)) return null;
  const href = activityHref(row.entity_type, row.entity_id, row.project_id);
  return href ? { summary: row.summary, href } : null;
}

export interface Suggestions {
  todos: Todo[];
  usual: string | null;
  last: { summary: string; href: string } | null;
  /** What this person usually does after their last action. Only when nothing in the list already says it. */
  next: { text: string; href: string } | null;
  /** Some reads failed, so the list may be short: said on the card rather than shown as "nothing to do". */
  incomplete: boolean;
}

const LIMIT = 200;

export async function loadSuggestions(supabase: SupabaseClient, session: { userId: string; isJagsStaff: boolean }, isAdmin: boolean): Promise<Suggestions> {
  let incomplete = false;
  async function rows<T>(what: string, read: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
    const { data, error } = await read;
    if (error) {
      console.error(`[suggestions] ${what}:`, error.message);
      incomplete = true;
      return [];
    }
    return (data ?? []) as T[];
  }
  const none = Promise.resolve([] as Row[]);
  const staff = session.isJagsStaff;

  type Submitted = Row & { prepared_by: string | null; reviewed_by: string | null };
  type Passed = Row & { inspector_id: string | null; review_status: string | null; irns: { voided_at: string | null }[] | { voided_at: string | null } | null };
  type Cert = { id: string; data_books: { project_id: string } | null };

  const [habits, activity, passed, itps, ncrs, punch, certs, booksToIssue] = await Promise.all([
    loadHabits(supabase, session.userId),
    rows<ActivityRow>(
      "activity",
      supabase
        .from(AUDIT_LOG_TABLE)
        .select("entity_type, entity_id, project_id, action, summary")
        .eq("actor_id", session.userId)
        .order("created_at", { ascending: false })
        .limit(100)
    ),
    staff
      ? rows<Passed>(
          "inspections",
          supabase
            .from(INSPECTION_RECORDS_TABLE)
            .select("id, project_id, inspector_id, review_status, irns(voided_at)")
            .in("overall_result", ["pass", "partial"])
            .or("review_status.is.null,review_status.eq.approved")
            .order("created_at", { ascending: false })
            .limit(LIMIT)
        )
      : Promise.resolve([] as Passed[]),
    staff
      ? rows<Submitted>("ITPs", supabase.from("itps").select("id, project_id, prepared_by, reviewed_by").eq("status", "under_review").order("created_at").limit(LIMIT))
      : Promise.resolve([] as Submitted[]),
    staff && isAdmin
      ? rows<Row>("NCRs", supabase.from("ncrs").select("id, project_id").eq("status", "pending_verification").order("created_at").limit(LIMIT))
      : none,
    staff && isAdmin
      ? rows<Row>("punch items", supabase.from(PUNCH_LIST_ITEMS_TABLE).select("id, project_id").eq("status", "resolved").order("resolved_at").limit(LIMIT))
      : none,
    staff
      ? rows<Cert>(
          "handovers",
          supabase.from("handover_certificates").select("id, data_books(project_id)").not("rejected_at", "is", null).is("superseded_at", null).limit(LIMIT)
        )
      : Promise.resolve([] as Cert[]),
    staff ? rows<Row>("data books", supabase.from("data_books").select("id, project_id").eq("status", "compiled").limit(LIMIT)) : none,
  ]);

  const unreleased = passed
    .filter((r) => ![r.irns ?? []].flat().some((i) => !i.voided_at))
    .reverse();
  const { todos, usual } = rankByHabit(
    buildTodos(
      {
        toReview: unreleased.filter((r) => !r.review_status && mayReview(r, session.userId)),
        toRelease: unreleased.filter((r) => r.review_status === "approved"),
        itps: itps.filter((r) => mayApprove(r, session.userId, isAdmin)),
        ncrs,
        punch,
        rejectedHandovers: certs.flatMap((c) => (c.data_books ? [{ id: c.id, project_id: c.data_books.project_id }] : [])),
        booksToIssue,
      },
      isAdmin
    ),
    (habits ?? activity).slice(0, 100).map((a) => a.entity_type)
  );
  return { todos, usual, last: lastWorkedOn(activity), next: usual ? null : usualNext(habits ?? activity), incomplete };
}
