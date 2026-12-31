-- 1. Any named member of the client's team can accept an ITP, not only the client's main contact.
-- 2. Automatic notices are on for NEW organisations.
--
-- Why 1: the app lets an Admin add several people under the client company, and those people can already accept
-- an NCR (is_project_client_party_user). accept_itp() only looked at the company's main contact, so when that
-- person was away the ITP stayed "waiting for the client" although a colleague could open it.
-- Who may accept is still: a signed-in person of an ACTIVE client company on that project. JAGS staff,
-- contractors and TPI still cannot. When an Admin has chosen one acceptor for the ITP, only that person can.
--
-- Why 2: asking the next person to sign was a manual press on every ITP unless an Admin found the setting. Only
-- the default for organisations created from now on changes; no existing organisation is changed, and
-- "proceed after notice" stays off everywhere until an Admin turns it on.
--
-- Idempotent. No data is changed. ROLLBACK: re-create accept_itp from 20261103000200, and
--   alter table public.organizations alter column auto_notify_signoffs set default false;

create or replace function public.accept_itp(target_itp_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  itp_org uuid;
  itp_project uuid;
  assigned_acceptor uuid;
  needs_approval boolean;
  is_client_person boolean;
begin
  select o.id, p.id, i.assigned_acceptor_user_id, coalesce(i.revision_needs_approval, false)
    into itp_org, itp_project, assigned_acceptor, needs_approval
  from public.itps i
  join public.projects p on p.id = i.project_id
  join public.organizations o on o.id = p.organization_id
  where i.id = target_itp_id;

  if itp_org is null then
    raise exception 'ITP not found';
  end if;

  if auth.uid() is null or not public.has_org_access(itp_org) then
    raise exception 'Not authorized for this organisation';
  end if;

  if needs_approval then
    raise exception 'This ITP has a revision awaiting approval — it can be accepted once that revision is approved';
  end if;

  is_client_person := public.is_project_client_party_user(itp_project);

  if assigned_acceptor is not null then
    if auth.uid() is distinct from assigned_acceptor then
      raise exception 'Only this ITP''s assigned acceptor can accept it';
    end if;
    if not is_client_person then
      raise exception 'The assigned acceptor is no longer an active client party on this project — a JAGS Admin must reassign or clear the acceptor before this ITP can be accepted';
    end if;
  elsif not is_client_person then
    raise exception 'Only a person from the client company on this project can accept this ITP';
  end if;

  update public.itps
  set status = 'client_accepted', client_accepted_by = auth.uid(), client_accepted_at = now(),
      client_accepted_revision = revision
  where id = target_itp_id and status = 'approved';

  if not found then
    raise exception 'ITP must be approved before it can be accepted';
  end if;
end;
$$;

revoke all on function public.accept_itp(uuid) from public, anon;
grant execute on function public.accept_itp(uuid) to authenticated;

alter table public.organizations alter column auto_notify_signoffs set default true;
