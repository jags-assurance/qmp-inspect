// Server-only read for "Finish project".
import type { SupabaseClient } from "@supabase/supabase-js";
import { ITP_ITEM_EVIDENCE_DOCUMENTS_TABLE, ITP_ITEM_MEASUREMENTS_TABLE } from "@/lib/itps/evidence-types";
import { chunkIds, fetchAll } from "@/lib/supabase/fetch-all";

/** Activities of approved ITPs that need a document or a measurement and have none. */
export async function countActivitiesWithoutEvidence(supabase: SupabaseClient, projectId: string): Promise<number> {
  const items = await fetchAll<{ id: string; evidence_type: number }>((from, to) =>
    supabase
      .from("itp_items")
      .select("id, evidence_type, itp_sections!inner(itps!inner(project_id, status))")
      .in("evidence_type", [2, 3])
      .eq("itp_sections.itps.project_id", projectId)
      .in("itp_sections.itps.status", ["approved", "client_accepted"])
      .order("id")
      .range(from, to)
      .returns<{ id: string; evidence_type: number }[]>()
  );
  const withRows = async (table: string, type: number) => {
    const ids = items.filter((i) => i.evidence_type === type).map((i) => i.id);
    const pages = await Promise.all(
      chunkIds(ids).map((x) => fetchAll<{ itp_item_id: string }>((from, to) => supabase.from(table).select("id, itp_item_id").in("itp_item_id", x).order("id").range(from, to).returns<{ itp_item_id: string }[]>()))
    );
    return pages.flat().map((r) => r.itp_item_id);
  };
  const found = new Set((await Promise.all([withRows(ITP_ITEM_EVIDENCE_DOCUMENTS_TABLE, 2), withRows(ITP_ITEM_MEASUREMENTS_TABLE, 3)])).flat());
  return items.filter((i) => !found.has(i.id)).length;
}
