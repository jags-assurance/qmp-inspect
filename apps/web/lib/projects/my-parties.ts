// Server-only read: the companies a login acts for.
import type { SupabaseClient } from "@supabase/supabase-js";
import { loaded } from "@/lib/errors/load-error";
import { PROJECT_PARTY_MEMBERS_TABLE } from "./party-access-types";

export interface MyParty {
  id: string;
  name: string;
  party_type: string;
  project_id: string;
  projects: { organization_id: string; name: string } | null;
}

const COLUMNS = "id, name, party_type, project_id, is_active, projects(organization_id, name)";

/**
 * Every active company this person acts for: as its linked login, or as a member of its team. The server and the
 * database let both sign, so every list of "what waits for you" must use this and not project_parties.user_id alone.
 */
export async function loadMyParties(supabase: SupabaseClient, userId: string): Promise<MyParty[]> {
  const [{ data: linked }, { data: member }] = await Promise.all([
    loaded(supabase.from("project_parties").select(COLUMNS).eq("user_id", userId).eq("is_active", true).returns<MyParty[]>(), "your project parties"),
    loaded(
      supabase
        .from(PROJECT_PARTY_MEMBERS_TABLE)
        .select(`project_parties!inner(${COLUMNS})`)
        .eq("user_id", userId)
        .eq("project_parties.is_active", true)
        .returns<{ project_parties: MyParty }[]>(),
      "your team memberships"
    ),
  ]);
  return [...new Map([...(linked ?? []), ...(member ?? []).map((m) => m.project_parties)].map((p) => [p.id, p])).values()];
}
