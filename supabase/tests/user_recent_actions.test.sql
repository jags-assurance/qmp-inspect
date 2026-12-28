-- Test for 20261229000100_user_recent_actions.sql against STUB tables. Run it on a throwaway database:
--
--   createdb t_recent && psql -v ON_ERROR_STOP=1 -d t_recent -f supabase/tests/user_recent_actions.test.sql
--
-- (From the repo root; it \i's the migration, twice, to prove it can be re-run.) Every check raises an exception on
-- failure, so a clean run ends with "user_recent_actions: all checks passed". Not part of CI: it needs a Postgres.
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;

create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth, public to authenticated, anon;

create table public.users (id uuid primary key, is_active boolean not null default true);
create table public.audit_log (
  id uuid primary key default gen_random_uuid(), organization_id uuid, project_id uuid,
  entity_type text not null, entity_id uuid not null, action text not null, actor_id uuid references public.users (id),
  summary text not null, changes jsonb, created_at timestamptz not null default now()
);

insert into public.users (id, is_active) values
  ('00000000-0000-0000-0000-00000000000a', true), ('00000000-0000-0000-0000-00000000000b', true), ('00000000-0000-0000-0000-00000000000c', false);
insert into public.audit_log (entity_type, entity_id, action, actor_id, summary, created_at)
select 'ncr', gen_random_uuid(), 'closed', '00000000-0000-0000-0000-00000000000a', 'secret text', now() - (n || ' minutes')::interval from generate_series(1, 250) n;
insert into public.audit_log (entity_type, entity_id, action, actor_id, summary, created_at) values
  ('itp', gen_random_uuid(), 'old', '00000000-0000-0000-0000-00000000000b', 's', now() - interval '91 days'),
  ('itp', gen_random_uuid(), 'gone', '00000000-0000-0000-0000-00000000000c', 's', now());

\i supabase/migrations/20261229000100_user_recent_actions.sql
\i supabase/migrations/20261229000100_user_recent_actions.sql

do $$
declare n int; cols text;
begin
  select count(*) into n from public.user_recent_actions;
  if n <> 200 then raise exception 'backfill should keep the latest 200 of one active person, got %', n; end if;

  select string_agg(column_name, ',' order by ordinal_position) into cols from information_schema.columns
   where table_schema = 'public' and table_name = 'user_recent_actions';
  if cols <> 'id,user_id,entity_type,action,created_at' then raise exception 'unexpected columns: %', cols; end if;

  -- A new action is remembered, and the oldest row goes.
  insert into public.audit_log (entity_type, entity_id, action, actor_id, summary) values ('itp', gen_random_uuid(), 'approved', '00000000-0000-0000-0000-00000000000a', 's');
  select count(*) into n from public.user_recent_actions where user_id = '00000000-0000-0000-0000-00000000000a';
  if n <> 200 then raise exception 'should stay at 200, got %', n; end if;
  if (select action from public.user_recent_actions order by created_at desc, id desc limit 1) <> 'approved' then raise exception 'new action not remembered'; end if;

  -- No actor: nothing to remember, and the audit row is still written.
  insert into public.audit_log (entity_type, entity_id, action, summary) values ('itp', gen_random_uuid(), 'system', 's');
  if exists (select 1 from public.user_recent_actions where action = 'system') then raise exception 'a system action was remembered'; end if;
end $$;

-- People read only their own rows and cannot write.
insert into public.audit_log (entity_type, entity_id, action, actor_id, summary) values ('ncr', gen_random_uuid(), 'created', '00000000-0000-0000-0000-00000000000b', 's');
set role authenticated;
set test.uid = '00000000-0000-0000-0000-00000000000b';
do $$
begin
  if (select count(*) from public.user_recent_actions) <> 1 then raise exception 'a person can see the wrong rows'; end if;
  begin
    insert into public.user_recent_actions (user_id, entity_type, action) values (auth.uid(), 'x', 'y');
    raise exception 'insert should be refused';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.user_recent_actions;
    raise exception 'delete should be refused';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role anon;
do $$
begin
  perform 1 from public.user_recent_actions;
  raise exception 'a signed-out visitor could read the table';
exception when insufficient_privilege then null;
end $$;
reset role;

-- Anonymising an account forgets its habits.
insert into public.audit_log (entity_type, entity_id, action, actor_id, summary)
values ('user', '00000000-0000-0000-0000-00000000000b', 'anonymised', '00000000-0000-0000-0000-00000000000a', 's');
do $$ begin
  if exists (select 1 from public.user_recent_actions where user_id = '00000000-0000-0000-0000-00000000000b') then raise exception 'rows of an anonymised account were kept'; end if;
end $$;

-- A fault here never blocks the real action.
alter table public.user_recent_actions rename to user_recent_actions_x;
insert into public.audit_log (entity_type, entity_id, action, actor_id, summary) values ('ncr', gen_random_uuid(), 'still_works', '00000000-0000-0000-0000-00000000000a', 's');
do $$ begin
  if not exists (select 1 from public.audit_log where action = 'still_works') then raise exception 'the audit row was lost'; end if;
end $$;

\echo user_recent_actions: all checks passed
