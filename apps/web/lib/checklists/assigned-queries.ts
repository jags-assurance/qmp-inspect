// Server-only read: activities assigned to one person (itp_items.assigned_to_user_id, 20261114000101).
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadOpenWork, type OpenWork } from "./open-work";

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** Open inspections given to `userId` by name, failed ones included, the earliest planned day first. Empty when they cannot be read. */
export async function loadAssignedToMe(supabase: Supabase, userId: string): Promise<OpenWork[]> {
  const work = await loadOpenWork(supabase, userId, { onlyAssigned: true }).catch((err) => {
    console.error("[checklists] could not read the assigned inspections:", err);
    return [];
  });
  return work.sort((a, b) => (a.plannedDate ?? "9999").localeCompare(b.plannedDate ?? "9999"));
}
