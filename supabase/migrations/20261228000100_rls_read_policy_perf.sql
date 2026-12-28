-- Performance: make the slowest row-access (SELECT) rules cheap. Same rows visible, no behaviour change.
--
-- Why: these rules proved access one row at a time by joining up to four tables (activity -> section -> ITP
-- -> project). A policy's sub-query is itself subject to RLS, so every joined table ran its own rule again for
-- every row. Reading activity_signoff_progress took over a second at 6,000 activities.
--
-- What: resolve the ids the caller may read ONCE per statement, inside SECURITY DEFINER set functions (the
-- shape 20261201000200 already uses for checklist_templates / checklist_items), and test membership.
--
-- Each table is keyed on its PARENT id, never its own id: the set is read from the statement's snapshot, so a
-- rule on the row's own id would reject the row an INSERT ... RETURNING has just created.
--
-- The old "is_jags_staff() and has_org_access()" and "is_client_itp_creator()" branches on itp_sections,
-- itp_items and activity_party_intervention could never add a row: they joined projects (or itp_items) under
-- RLS, which already required has_project_access. itps_select calls is_client_itp_creator() directly, so it
-- is left alone. Insert / update / delete rules are untouched. Idempotent: safe to re-run.

create or replace function public.accessible_itp_ids()
returns setof uuid
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select i.id
  from public.itps i
  where i.project_id in (
    select p.id from public.projects p where public.has_project_access(p.id, p.organization_id)
  );
$$;

create or replace function public.accessible_itp_section_ids()
returns setof uuid
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select s.id
  from public.itp_sections s
  join public.itps i on i.id = s.itp_id
  where i.project_id in (
    select p.id from public.projects p where public.has_project_access(p.id, p.organization_id)
  );
$$;

create or replace function public.accessible_vault_folder_ids()
returns setof uuid
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select f.id
  from public.vault_folders f
  where f.project_id in (
    select p.id from public.projects p where public.has_project_access(p.id, p.organization_id)
  );
$$;

revoke all on function public.accessible_itp_ids() from public, anon;
revoke all on function public.accessible_itp_section_ids() from public, anon;
revoke all on function public.accessible_vault_folder_ids() from public, anon;
grant execute on function public.accessible_itp_ids() to authenticated, service_role;
grant execute on function public.accessible_itp_section_ids() to authenticated, service_role;
grant execute on function public.accessible_vault_folder_ids() to authenticated, service_role;

drop policy if exists itp_sections_select on public.itp_sections;
create policy itp_sections_select on public.itp_sections
  for select using (itp_id in (select public.accessible_itp_ids()));

drop policy if exists itp_items_select on public.itp_items;
create policy itp_items_select on public.itp_items
  for select using (section_id in (select public.accessible_itp_section_ids()));

drop policy if exists activity_party_intervention_select on public.activity_party_intervention;
create policy activity_party_intervention_select on public.activity_party_intervention
  for select using (itp_item_id in (select public.accessible_itp_item_ids()));

drop policy if exists activity_signoff_progress_select on public.activity_signoff_progress;
create policy activity_signoff_progress_select on public.activity_signoff_progress
  for select using (itp_item_id in (select public.accessible_itp_item_ids()));

drop policy if exists itp_item_measurements_select on public.itp_item_measurements;
create policy itp_item_measurements_select on public.itp_item_measurements
  for select using (itp_item_id in (select public.accessible_itp_item_ids()));

drop policy if exists itp_item_evidence_documents_select on public.itp_item_evidence_documents;
create policy itp_item_evidence_documents_select on public.itp_item_evidence_documents
  for select using (itp_item_id in (select public.accessible_itp_item_ids()));

-- Data-book PDFs filed in the vault stay limited to people who may read the handover; only those rows pay
-- for the extra check.
drop policy if exists vault_documents_select on public.vault_documents;
create policy vault_documents_select on public.vault_documents
  for select using (
    folder_id in (select public.accessible_vault_folder_ids())
    and (
      storage_path is null
      or storage_path not like 'generated-documents:databooks/%'
      or exists (
        select 1
        from public.vault_folders f
        join public.projects p on p.id = f.project_id
        where f.id = vault_documents.folder_id
          and public.can_read_handover(p.id, p.organization_id)
      )
    )
  );
