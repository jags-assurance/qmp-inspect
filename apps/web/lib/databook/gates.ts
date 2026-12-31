import type { DataBookReadiness } from "./readiness";

/** One check that must pass before a final Data Book can be made. */
export interface DataBookGate {
  label: string;
  ok: boolean;
  detail: string;
  /** What is missing; null when the check passes. */
  fix: string | null;
  href: string;
}

const CORE_GATE_LABELS = new Set([
  "ITPs approved or accepted",
  "Inspection records with issued IRN",
  "Checklists completed",
  "ITP activities inspected and passed",
  "Hold and witness points signed off",
]);

/** Every check on the project's work, each with what is missing and where to fix it. Shared by the Data Book page and Finish project. */
export function dataBookGates(readiness: DataBookReadiness, projectId: string): DataBookGate[] {
  const base = `/inspect/projects/${projectId}`;
  const categories = [
    { label: "ITPs approved or accepted", cat: readiness.itps, href: `${base}?tab=itps` },
    { label: "Inspection records with issued IRN", cat: readiness.inspectionRecords, href: `/inspect/inspections?project=${projectId}` },
    { label: "Checklists completed", cat: readiness.checklists, href: `${base}?tab=itps` },
    { label: "Calibration certificates in date", cat: readiness.calibrationRegister, href: `${base}/registers?reg=calibration` },
    { label: "Welder qualifications valid", cat: readiness.welderRegister, href: `${base}/registers?reg=welder` },
    { label: "Personnel certifications valid", cat: readiness.personnelRegister, href: `${base}/registers?reg=personnel` },
    { label: "Materials approved and released", cat: readiness.materialRegister, href: `${base}/registers?reg=material` },
    { label: "Standalone assignments cleared", cat: readiness.standaloneAssignments, href: `/inspect/standalone?project=${projectId}` },
    { label: "NCRs closed", cat: readiness.ncrs, href: `/inspect/ncrs?project=${projectId}` },
    { label: "ITP activities inspected and passed", cat: readiness.activitiesExecuted, href: `/inspect/inspections?project=${projectId}` },
    { label: "Hold and witness points signed off", cat: readiness.holdPoints, href: `${base}?tab=itps` },
  ];
  return [
    ...categories.map(({ label, cat, href }) => {
      // A core category with nothing in it is "not started", not "complete".
      const ok = cat.percentage === 100 && !(CORE_GATE_LABELS.has(label) && cat.total === 0);
      return {
        label,
        ok,
        detail: cat.total === 0 ? "No items yet" : `${cat.ready} of ${cat.total} (${cat.percentage}%)`,
        fix: ok ? null : cat.total === 0 ? "Nothing is recorded here yet" : `${cat.total - cat.ready} outstanding`,
        href,
      };
    }),
    {
      label: "Punch list has zero open items",
      ok: readiness.openPunchItems === 0,
      detail: readiness.openPunchItems === 0 ? "Clear" : `${readiness.openPunchItems} open or unverified`,
      fix: readiness.openPunchItems === 0 ? null : "Close or verify each item",
      href: `${base}/punch-list`,
    },
  ];
}
