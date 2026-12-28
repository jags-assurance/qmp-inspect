// Who has to sign a document, who did, and how: the one place the inspection report, the release note and the
// NCRs get their signature cards from. A card never leaves the reader guessing: it says that the party signed,
// that JAGS signed for them (and why), that the sign-off is still awaited, or that none is required.
import type { SupabaseClient } from "@supabase/supabase-js";
import { RECORDED_SIGN_OFF, type SignatureCard } from "./documentDesign";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tables newer than the generated types
type Db = SupabaseClient<any, any, any>;

export const JAGS_ORGANISATION = "JAGS Assurance";

export interface SignatureParty {
  id: string;
  party_type: string;
  name: string;
}
export interface RequiredSignoff {
  project_party_id: string;
  intervention: string;
}
export interface SignoffRow extends RequiredSignoff {
  status: string;
  signed_off_at: string | null;
  signed_off_by: string | null;
  on_behalf_reason?: string | null;
}
export interface Person {
  name: string | null;
  isStaff: boolean;
  /** JAGS for staff, otherwise the project party the person belongs to. */
  organisation: string | null;
}

const PARTY_ROLES: [type: string, role: string][] = [
  ["client", "Client representative"],
  ["main_contractor", "Main contractor"],
  ["subcontractor", "Subcontractor"],
  ["tpi_lab", "TPI / Lab"],
];
const LEVEL_LABEL: Record<string, string> = { H: "Hold", W: "Witness", R: "Review", S: "Surveillance" };

/**
 * One card per party on the project. `required` is null when the inspection has no ITP activity behind it, so
 * whether a party must sign is unknown and the space stays blank for a handwritten signature.
 */
export function partySignatureCards(parties: SignatureParty[], required: RequiredSignoff[] | null, rows: SignoffRow[], people: Map<string, Person>): SignatureCard[] {
  return PARTY_ROLES.flatMap(([type, role]) =>
    parties
      .filter((p) => p.party_type === type)
      .map((party): SignatureCard => {
        const card = { role, organisation: party.name };
        const own = rows.filter((r) => r.project_party_id === party.id);
        const signed = own
          .filter((r) => r.status === "signed_off" && r.signed_off_at)
          .sort((a, b) => ((a.signed_off_at ?? "") < (b.signed_off_at ?? "") ? 1 : -1))[0];
        if (signed) {
          const signer = signed.signed_off_by ? people.get(signed.signed_off_by) : undefined;
          // JAGS staff signing for another company must never read as that company's own signature.
          if (signer?.isStaff) {
            const reason = signed.on_behalf_reason?.trim();
            return {
              ...card,
              name: signer.name ? `${signer.name} (JAGS)` : "JAGS staff",
              recorded: `Signed by JAGS on behalf of this party${reason ? `. Reason: ${reason.length > 90 ? `${reason.slice(0, 87)}...` : reason}` : ""}`,
              tone: "warn",
              date: signed.signed_off_at,
            };
          }
          return { ...card, name: signer?.name, recorded: RECORDED_SIGN_OFF, date: signed.signed_off_at };
        }
        if (own.some((r) => r.status === "proceeded_no_response")) return { ...card, recorded: "No response after notice; work proceeded", tone: "warn" };
        if (required === null) return card;
        const levels = [...new Set([...required.filter((r) => r.project_party_id === party.id), ...own].map((r) => LEVEL_LABEL[r.intervention] ?? r.intervention))];
        return levels.length
          ? { ...card, recorded: `Awaiting sign-off (${levels.join(", ")})`, tone: "warn" }
          : { ...card, recorded: "Not required for this activity", tone: "muted" };
      })
  );
}

/** A signature drawn on the device during the inspection. Named but not drawn is said, not left blank. */
export function drawnSignatureCard(role: string, organisation: string | null, name: string | null, signature: string | null, date: string | null): SignatureCard {
  return signature ? { role, organisation, name, signature, date } : { role, organisation, name, recorded: "No signature captured", tone: "warn" };
}

export interface NcrSignatureInput {
  raisedBy: Person | null;
  raisedAt: string | null;
  responsibleParty: string | null;
  assignedTo: Person | null;
  hasCorrectiveAction: boolean;
  closedBy: Person | null;
  closedAt: string | null;
  clientName: string | null;
  clientAcceptanceRequired: boolean;
  clientDecision: string | null;
  clientDecidedBy: Person | null;
  clientDecidedAt: string | null;
}

/** An NCR is signed by the people who act on it, in order; parties with no part in it get no empty box. */
export function ncrSignatureCards(n: NcrSignatureInput): SignatureCard[] {
  const cards: SignatureCard[] = [
    { role: "Raised by", organisation: n.raisedBy?.organisation, name: n.raisedBy?.name, recorded: n.raisedBy ? "Raised electronically in QMP Inspect" : null, date: n.raisedAt },
    {
      role: "Corrective action by",
      organisation: n.responsibleParty ?? n.assignedTo?.organisation,
      name: n.assignedTo?.name,
      recorded: n.hasCorrectiveAction ? "Corrective action recorded in QMP Inspect" : "Corrective action awaited",
      tone: n.hasCorrectiveAction ? "ok" : "warn",
    },
    n.closedAt
      ? { role: "Verified and closed by", organisation: n.closedBy?.organisation, name: n.closedBy?.name, recorded: "Verified and closed electronically in QMP Inspect", date: n.closedAt }
      : { role: "Verified and closed by", organisation: JAGS_ORGANISATION, recorded: "Awaiting verification", tone: "warn" },
  ];
  if (n.clientDecidedAt) {
    const accepted = n.clientDecision !== "rejected";
    cards.push({
      role: "Client acceptance",
      organisation: n.clientName,
      name: n.clientDecidedBy?.isStaff ? `${n.clientDecidedBy.name ?? "Staff"} (JAGS)` : n.clientDecidedBy?.name,
      recorded: `${accepted ? "Accepted" : "Rejected"} electronically in QMP Inspect${n.clientDecidedBy?.isStaff ? ", recorded by JAGS for the client" : ""}`,
      tone: accepted && !n.clientDecidedBy?.isStaff ? "ok" : "warn",
      date: n.clientDecidedAt,
    });
  } else if (n.clientAcceptanceRequired) {
    cards.push({ role: "Client acceptance", organisation: n.clientName, recorded: "Awaiting client acceptance", tone: "warn" });
  }
  return cards;
}

/** Names of the given users and who they work for on this project. */
export async function loadPeople(supabase: Db, projectId: string, ids: (string | null | undefined)[]): Promise<Map<string, Person>> {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (wanted.length === 0) return new Map();
  const [users, parties] = await Promise.all([
    supabase.from("users").select("id, full_name, is_jags_staff").in("id", wanted),
    supabase.from("project_parties").select("name, user_id, project_party_members(user_id)").eq("project_id", projectId),
  ]);
  // Without this the document could show a JAGS signature as the party's own: fail and retry instead.
  if (users.error || parties.error) throw new Error(`Failed to load signatories: ${(users.error ?? parties.error)?.message}`);
  const partyRows = (parties.data ?? []) as { name: string; user_id: string | null; project_party_members: { user_id: string | null }[] | null }[];
  return new Map(
    ((users.data ?? []) as { id: string; full_name: string | null; is_jags_staff: boolean | null }[]).map((u) => [
      u.id,
      {
        name: u.full_name,
        isStaff: u.is_jags_staff === true,
        organisation: u.is_jags_staff ? JAGS_ORGANISATION : (partyRows.find((p) => p.user_id === u.id || p.project_party_members?.some((m) => m.user_id === u.id))?.name ?? null),
      },
    ])
  );
}

/** The party cards for one ITP activity (or for a standalone inspection when there is none). */
export async function loadPartySignatureCards(supabase: Db, projectId: string, itpItemId: string | null): Promise<SignatureCard[]> {
  const { data: parties, error: partiesError } = await supabase.from("project_parties").select("id, party_type, name").eq("project_id", projectId).eq("is_active", true).order("name");
  if (partiesError) throw new Error(`Failed to load project parties: ${partiesError.message}`);
  if (!itpItemId) return partySignatureCards((parties ?? []) as SignatureParty[], null, [], new Map());
  const [required, progress] = await Promise.all([
    supabase.from("activity_party_intervention").select("project_party_id, intervention").eq("itp_item_id", itpItemId),
    supabase.from("activity_signoff_progress").select("*").eq("itp_item_id", itpItemId),
  ]);
  if (required.error || progress.error) throw new Error(`Failed to load activity sign-offs: ${(required.error ?? progress.error)?.message}`);
  const rows = (progress.data ?? []) as SignoffRow[];
  const people = await loadPeople(supabase, projectId, rows.map((r) => r.signed_off_by));
  return partySignatureCards((parties ?? []) as SignatureParty[], (required.data ?? []) as RequiredSignoff[], rows, people);
}

/** The cards for an NCR. The client-acceptance columns are newer, so a missing one only drops that card. */
export async function loadNcrSignatureCards(
  supabase: Db,
  ncr: { id: string; project_id: string; raised_by: string | null; created_at: string | null; assigned_to: string | null; closed_by: string | null; closed_at: string | null; corrective_action: string | null }
): Promise<SignatureCard[]> {
  const [{ data: responsible }, { data: client }, { data: acceptance }] = await Promise.all([
    supabase.from("ncrs").select("project_parties(name)").eq("id", ncr.id).maybeSingle<{ project_parties: { name: string } | null }>(),
    supabase.from("project_parties").select("name").eq("project_id", ncr.project_id).eq("party_type", "client").eq("is_active", true).limit(1).maybeSingle<{ name: string }>(),
    supabase
      .from("ncrs")
      .select("client_acceptance_required, client_accepted_at, client_accepted_by, client_acceptance_decision")
      .eq("id", ncr.id)
      .maybeSingle<{ client_acceptance_required: boolean; client_accepted_at: string | null; client_accepted_by: string | null; client_acceptance_decision: string | null }>(),
  ]);
  const people = await loadPeople(supabase, ncr.project_id, [ncr.raised_by, ncr.assigned_to, ncr.closed_by, acceptance?.client_accepted_by]);
  const person = (id: string | null | undefined) => (id ? (people.get(id) ?? null) : null);
  return ncrSignatureCards({
    raisedBy: person(ncr.raised_by),
    raisedAt: ncr.created_at,
    responsibleParty: responsible?.project_parties?.name ?? null,
    assignedTo: person(ncr.assigned_to),
    hasCorrectiveAction: Boolean(ncr.corrective_action?.trim()),
    closedBy: person(ncr.closed_by),
    closedAt: ncr.closed_at,
    clientName: client?.name ?? null,
    clientAcceptanceRequired: acceptance?.client_acceptance_required === true,
    clientDecision: acceptance?.client_acceptance_decision ?? null,
    clientDecidedBy: person(acceptance?.client_accepted_by),
    clientDecidedAt: acceptance?.client_accepted_at ?? null,
  });
}
