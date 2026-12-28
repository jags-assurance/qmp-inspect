/**
 * Where a recent-activity row should open: the record the event is about when it has its own page,
 * otherwise the right tab of its project. Null only when there is nothing sensible to open.
 */
export function activityHref(entityType: string, entityId: string | null, projectId: string | null): string | null {
  const project = (tab?: string) => (projectId ? `/inspect/projects/${projectId}${tab ? `?tab=${tab}` : ""}` : null);
  switch (entityType) {
    case "ncr":
      return entityId ? `/inspect/ncrs/${entityId}` : project("ncrs");
    case "itp":
      return entityId ? `/inspect/itps?itp=${entityId}` : project("itps");
    case "itp_item":
    case "itp_item_measurement":
    case "itp_item_evidence_document":
    case "activity_party_intervention":
    case "signoff":
    case "expected_record":
      return project("itps");
    case "inspection_record":
      return entityId ? `/inspect/inspections/${entityId}` : project();
    case "punch_list_item":
      return projectId ? `/inspect/projects/${projectId}?tab=punch-list${entityId ? `&item=${entityId}` : ""}` : null;
    case "standalone_assignment":
      return entityId ? `/inspect/standalone/${entityId}` : "/inspect/standalone";
    case "handover_certificate":
    case "data_book":
      return project("data-book");
    case "calibration_entry":
    case "welder_qualification_entry":
    case "material_register_entry":
      return project("registers");
    case "vault_document":
      return "/inspect/vault";
    case "itp_master_proposal":
      return "/inspect/itp-master/proposals";
    case "organization_branding":
      return "/inspect/settings?section=branding";
    case "staff_access_grant":
      return "/inspect/settings?section=staff-access";
    default:
      return project();
  }
}
