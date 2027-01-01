-- Shows what 2026-12-31_notices_on_and_old_company_access.sql will change. Reads only: nothing is changed.
with people as (
  select pp.project_id, pp.is_active, pp.name as company, pp.user_id from public.project_parties pp where pp.user_id is not null
  union
  select pp.project_id, pp.is_active, pp.name, m.user_id
  from public.project_party_members m join public.project_parties pp on pp.id = m.project_party_id
  where m.user_id is not null
),
losing as (
  select p.project_id, p.user_id, string_agg(distinct p.company, ', ') as company
  from people p join public.users u on u.id = p.user_id and not u.is_jags_staff
  group by p.project_id, p.user_id
  having not bool_or(p.is_active)
)
select 'Notices will turn on' as change, o.name as name, null::text as company,
  (select count(*) from public.activity_signoff_progress s
     join public.itp_items i on i.id = s.itp_item_id join public.itp_sections c on c.id = i.section_id
     join public.itps t on t.id = c.itp_id join public.projects p on p.id = t.project_id
   where p.organization_id = o.id and s.status = 'pending' and t.status in ('approved', 'client_accepted')) || ' sign-offs not asked yet' as detail
from public.organizations o
where o.auto_notify_signoffs is false and o.is_active
union all
select 'Access will be removed', coalesce(u.full_name, u.email), l.company, p.name
from losing l
join public.access_grants g on g.scope_type = 'project' and g.project_id = l.project_id and g.user_id = l.user_id
join public.users u on u.id = l.user_id
join public.projects p on p.id = l.project_id
order by 1 desc, 2;
