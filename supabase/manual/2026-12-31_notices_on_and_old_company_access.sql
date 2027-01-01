-- One-time setup after the 31 December 2026 release. Run in the Supabase SQL Editor.
--
--  1. Turns automatic notices on for every organisation in use.
--  2. Removes project access from people of companies that are ALREADY deactivated. Before this release only the
--     company's main contact lost access; its team members could still open the project.
--
-- Same rules as the app's Deactivate button (lib/projects/party-people-access.ts). Not touched: JAGS staff, people who
-- are also on another active company of the same project, their access to other projects, their login, and every
-- record. "Proceed after notice" stays as it is. No company is reactivated. Safe to run twice.
-- Run 2026-12-31_notices_on_and_old_company_access_PREVIEW.sql first: it lists who and what this will change.
--
-- UNDO: Reactivate the company in the app (gives its people access again), and untick automatic notices in
-- Settings > Numbering > Sign-off automation. Every change is in the audit log with action 'release_setup'.

begin;

with turned_on as (
  update public.organizations set auto_notify_signoffs = true
  where auto_notify_signoffs is false and is_active
  returning id
)
insert into public.audit_log (organization_id, entity_type, entity_id, action, summary, changes)
select id, 'organization', id, 'release_setup', 'Sign-off automation: notify automatically on (one-time setup)', '{"auto_notify_signoffs": true}'::jsonb
from turned_on;

with people as (
  select pp.project_id, pp.is_active, pp.user_id from public.project_parties pp where pp.user_id is not null
  union
  select pp.project_id, pp.is_active, m.user_id
  from public.project_party_members m join public.project_parties pp on pp.id = m.project_party_id
  where m.user_id is not null
),
losing as (
  select p.project_id, p.user_id
  from people p join public.users u on u.id = p.user_id and not u.is_jags_staff
  group by p.project_id, p.user_id
  having not bool_or(p.is_active)
),
removed as (
  delete from public.access_grants g using losing l
  where g.scope_type = 'project' and g.project_id = l.project_id and g.user_id = l.user_id
  returning g.organization_id, g.project_id, g.user_id, g.role
)
insert into public.audit_log (organization_id, project_id, entity_type, entity_id, action, summary, changes)
select organization_id, project_id, 'project', project_id, 'release_setup', 'Project access removed: the person''s company is deactivated on this project', jsonb_build_object('user_id', user_id, 'role', role)
from removed;

commit;

select
  (select count(*) from public.organizations where auto_notify_signoffs) as organisations_with_notices_on,
  (select count(*) from public.audit_log where action = 'release_setup' and entity_type = 'project') as people_access_removed;
