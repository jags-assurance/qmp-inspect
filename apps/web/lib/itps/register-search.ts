import type { SupabaseClient } from "@supabase/supabase-js";
import { loadError } from "@/lib/errors/load-error";
import { fetchAll } from "@/lib/supabase/fetch-all";

/**
 * The ITP register's search, shared by the page and its PDF and Excel exports so "what you see is what you export":
 * ITP number, title, and the project's name / number. The project match is resolved to ids first (PostgREST cannot OR
 * across an embedded table). Returns the `.or()` clause, or null when there is nothing to search for.
 */
export async function itpSearchClause(supabase: SupabaseClient, q: string): Promise<string | null> {
  const sq = q.replace(/[,()%*\\]/g, " ").trim();
  if (!sq) return null;
  const { data, error } = await supabase
    .from("projects")
    .select("id")
    .or(`name.ilike.%${sq}%,project_number.ilike.%${sq}%`)
    .limit(200)
    .returns<{ id: string }[]>();
  if (error) throw loadError("projects", { error });
  const projectIds = (data ?? []).map((p) => p.id);
  return [`itp_number.ilike.%${sq}%`, `title.ilike.%${sq}%`, ...(projectIds.length ? [`project_id.in.(${projectIds.join(",")})`] : [])].join(",");
}

/** Ids of the ITPs with at least one activity of this discipline (paged past the 1000-row read cap). */
export async function itpIdsForDiscipline(supabase: SupabaseClient, disciplineId: string): Promise<string[]> {
  const rows = await fetchAll<{ itp_sections: { itp_id: string } | null }>((from, to) =>
    supabase
      .from("itp_items")
      .select("id, itp_sections(itp_id)")
      .eq("discipline_id", disciplineId)
      .order("id")
      .range(from, to)
      .returns<{ itp_sections: { itp_id: string } | null }[]>()
  );
  return [...new Set(rows.map((r) => r.itp_sections?.itp_id).filter((id): id is string => Boolean(id)))];
}
