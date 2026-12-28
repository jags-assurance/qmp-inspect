-- Remembers which kinds of work each person does, so the dashboard can suggest their likely next step.
--
-- Privacy: only the kind of record, the name of the action and the time. No record id, project, text or address.
-- A person can read only their own rows, nobody can write them from the app, and rows are dropped after 90 days,
-- beyond the latest 200 per person, and when the account is anonymised.
--
-- Filled by a trigger on audit_log, which already receives every key action, so no screen has to report anything.
-- A failure here never blocks the action itself. Idempotent: safe to re-run. Nothing existing is changed or removed.

create table if not exists public.user_recent_actions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  entity_type text not null,
  action text not null,
  created_at timestamptz not null default now()
);

create index if not exists user_recent_actions_user_created_idx
  on public.user_recent_actions (user_id, created_at desc);

alter table public.user_recent_actions enable row level security;

revoke all on public.user_recent_actions from anon, authenticated;
grant select on public.user_recent_actions to authenticated;

drop policy if exists user_recent_actions_select_own on public.user_recent_actions;
create policy user_recent_actions_select_own on public.user_recent_actions
  for select to authenticated
  using (user_id = (select auth.uid()));
-- Deliberately no insert/update/delete policy: only the trigger below writes.

create or replace function public.remember_user_action()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.entity_type = 'user' and new.action = 'anonymised' then
    delete from public.user_recent_actions where user_id = new.entity_id;
  end if;

  if new.actor_id is not null then
    insert into public.user_recent_actions (user_id, entity_type, action, created_at)
    values (new.actor_id, new.entity_type, new.action, new.created_at);

    delete from public.user_recent_actions
     where user_id = new.actor_id
       and (
         created_at < now() - interval '90 days'
         or id in (
           select id from public.user_recent_actions
            where user_id = new.actor_id
            order by created_at desc, id desc
            offset 200
         )
       );
  end if;
  return null;
exception when others then
  -- Only a suggestion: never block or undo the real action.
  return null;
end;
$$;

revoke all on function public.remember_user_action() from public, anon, authenticated;

drop trigger if exists audit_log_remember_user_action on public.audit_log;
create trigger audit_log_remember_user_action
  after insert on public.audit_log
  for each row execute function public.remember_user_action();

-- Start from what people did recently, once, so suggestions work from the first day.
insert into public.user_recent_actions (user_id, entity_type, action, created_at)
select actor_id, entity_type, action, created_at
  from (
    select a.actor_id, a.entity_type, a.action, a.created_at,
           row_number() over (partition by a.actor_id order by a.created_at desc) as n
      from public.audit_log a
      join public.users u on u.id = a.actor_id and u.is_active
     where a.created_at > now() - interval '90 days'
  ) recent
 where n <= 200
   and not exists (select 1 from public.user_recent_actions)
 order by created_at;

comment on table public.user_recent_actions is
  'Per-user habit for dashboard suggestions: kind of record, action name and time only. Own rows readable; written by trigger from audit_log; kept 90 days / 200 rows.';
