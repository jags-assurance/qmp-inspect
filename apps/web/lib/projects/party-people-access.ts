import type { SupabaseClient } from "@supabase/supabase-js";
import { PROJECT_PARTY_MEMBERS_TABLE } from "./party-access-types";

/**
 * Project access for ALL the people of a company on a project: the main contact (project_parties.user_id) and
 * everyone added under Members (project_party_members). has_project_access() only looks at access_grants, so
 * deactivating a company has to remove each person's grant, and reactivating it has to give each one back.
 */

export interface PartyPerson {
  user_id: string;
  party_type: string;
}

interface PartyWithPeople {
  id: string;
  user_id: string | null;
  party_type: string;
  is_active: boolean;
  project_party_members: { user_id: string | null }[] | null;
}

/**
 * Who loses access when `partyIds` are deactivated: everybody on them, except JAGS staff (they work on the project in
 * their own right) and people who are also on another company that is still active on this project. Pure.
 */
export function peopleLosingAccess(parties: PartyWithPeople[], partyIds: string[], staffIds: Set<string>): string[] {
  const closing = new Set(partyIds);
  const people = (p: PartyWithPeople) => [p.user_id, ...(p.project_party_members ?? []).map((m) => m.user_id)].filter((x): x is string => !!x);
  const stillNeeded = new Set(parties.filter((p) => p.is_active && !closing.has(p.id)).flatMap(people));
  return [...new Set(parties.filter((p) => closing.has(p.id)).flatMap(people))].filter((id) => !stillNeeded.has(id) && !staffIds.has(id));
}

/** Who gets access back when `partyIds` are reactivated, each with their company's type as the role. Pure. */
export function peopleRegainingAccess(parties: PartyWithPeople[], partyIds: string[], staffIds: Set<string>): PartyPerson[] {
  const opening = new Set(partyIds);
  const out = new Map<string, PartyPerson>();
  for (const p of parties) {
    if (!opening.has(p.id)) continue;
    for (const id of [p.user_id, ...(p.project_party_members ?? []).map((m) => m.user_id)]) {
      if (id && !staffIds.has(id) && !out.has(id)) out.set(id, { user_id: id, party_type: p.party_type });
    }
  }
  return [...out.values()];
}

async function loadParties(supabase: SupabaseClient, projectId: string): Promise<{ parties: PartyWithPeople[]; staffIds: Set<string> } | null> {
  const { data: rows, error } = await supabase
    .from("project_parties")
    .select("id, user_id, party_type, is_active")
    .eq("project_id", projectId)
    .returns<Omit<PartyWithPeople, "project_party_members">[]>();
  if (error || !rows) return null;
  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return { parties: [], staffIds: new Set() };
  const { data: members, error: membersError } = await supabase
    .from(PROJECT_PARTY_MEMBERS_TABLE)
    .select("project_party_id, user_id")
    .in("project_party_id", ids)
    .not("user_id", "is", null)
    .returns<{ project_party_id: string; user_id: string | null }[]>();
  if (membersError) return null;
  const parties = rows.map((r) => ({ ...r, project_party_members: (members ?? []).filter((m) => m.project_party_id === r.id) }));
  const userIds = [...new Set(parties.flatMap((p) => [p.user_id, ...p.project_party_members.map((m) => m.user_id)]).filter((x): x is string => !!x))];
  if (userIds.length === 0) return { parties, staffIds: new Set() };
  const { data: staff, error: staffError } = await supabase.from("users").select("id").in("id", userIds).eq("is_jags_staff", true).returns<{ id: string }[]>();
  if (staffError) return null;
  return { parties, staffIds: new Set((staff ?? []).map((s) => s.id)) };
}

/** Call AFTER the parties were marked inactive. False when some access could not be removed. */
export async function revokePartyPeopleAccess(supabase: SupabaseClient, projectId: string, partyIds: string[]): Promise<boolean> {
  const loaded = await loadParties(supabase, projectId);
  if (!loaded) return false;
  const ids = peopleLosingAccess(loaded.parties, partyIds, loaded.staffIds);
  if (ids.length === 0) return true;
  const { error } = await supabase.from("access_grants").delete().eq("project_id", projectId).eq("scope_type", "project").in("user_id", ids);
  return !error;
}

/** Call AFTER the parties were marked active. False when some access could not be given back. */
export async function restorePartyPeopleAccess(supabase: SupabaseClient, projectId: string, organizationId: string, partyIds: string[]): Promise<boolean> {
  const loaded = await loadParties(supabase, projectId);
  if (!loaded) return false;
  let ok = true;
  for (const person of peopleRegainingAccess(loaded.parties, partyIds, loaded.staffIds)) {
    const { error } = await supabase.from("access_grants").insert({
      user_id: person.user_id,
      scope_type: "project",
      organization_id: organizationId,
      project_id: projectId,
      role: person.party_type,
    });
    // 23505: this person already has a grant on the project.
    if (error && error.code !== "23505") {
      ok = false;
      console.error(`[projects] could not restore access on project ${projectId}:`, error.code ?? "", error.message);
    }
  }
  return ok;
}
