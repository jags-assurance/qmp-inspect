import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingDbObject } from "@/lib/databook/db-errors";

/** One remembered action: the kind of record and the action's name. Never which record, or what was written. */
export interface HabitRow {
  entity_type: string;
  action: string;
}

const NEXT_PLACE: Record<string, { text: string; href: string }> = {
  itp: { text: "Work on an ITP", href: "/inspect/itps" },
  itp_item: { text: "Work on an ITP", href: "/inspect/itps" },
  signoff: { text: "Sign off or notify on an ITP", href: "/inspect/itps" },
  inspection_record: { text: "Work on an inspection", href: "/inspect/inspections" },
  irn: { text: "Issue a release note (IRN)", href: "/inspect/inspections" },
  ncr: { text: "Work on an NCR", href: "/inspect/ncrs" },
  vault_document: { text: "Work in the Document Vault", href: "/inspect/vault" },
  handover_certificate: { text: "Work on a handover", href: "/inspect/handover" },
  standalone_assignment: { text: "Work on a standalone assignment", href: "/inspect/standalone" },
};

/**
 * What this person usually does after the thing they did last. `rows` is newest first. Says nothing until the same
 * order has happened three times, or when the usual follow-up is more of the same.
 */
export function usualNext(rows: HabitRow[]): { text: string; href: string } | null {
  const work = rows.filter((r) => r.entity_type in NEXT_PLACE);
  const last = work[0];
  if (!last) return null;
  const counts = new Map<string, number>();
  for (let i = work.length - 1; i > 0; i--) {
    if (work[i].entity_type !== last.entity_type || work[i].action !== last.action) continue;
    const place = NEXT_PLACE[work[i - 1].entity_type].href;
    counts.set(place, (counts.get(place) ?? 0) + 1);
  }
  const best = [...counts].sort((a, b) => b[1] - a[1])[0];
  if (!best || best[1] < 3 || best[0] === NEXT_PLACE[last.entity_type].href) return null;
  return Object.values(NEXT_PLACE).find((p) => p.href === best[0]) ?? null;
}

/** This person's own recent actions, newest first; null when the table is not in the database yet. */
export async function loadHabits(supabase: SupabaseClient, userId: string): Promise<HabitRow[] | null> {
  const { data, error } = await supabase
    .from("user_recent_actions")
    .select("entity_type, action")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    if (!isMissingDbObject(error)) console.error("[habits]", error.message);
    return null;
  }
  return (data ?? []) as HabitRow[];
}
