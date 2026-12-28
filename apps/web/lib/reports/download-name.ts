/**
 * The file name a person sees when downloading a generated document. Storage paths carry a content tag and a
 * timestamp so copies never overwrite each other ("KPI-IRN-1-rev1-h123af39d3bfb-1798369501584.pdf"); this gives
 * back the clean document name ("KPI-IRN-1-rev1.pdf"). The storage path itself is not changed.
 */
export function downloadFileName(storagePath: string): string {
  const parts = storagePath.split("/");
  const file = parts[parts.length - 1] ?? "";
  const dot = file.lastIndexOf(".");
  const base = dot > 0 ? file.slice(0, dot) : file;
  const extension = dot > 0 ? file.slice(dot) : "";

  // Report packs are all stored as "report-pack"; their folder says which one it is.
  if (base === "report-pack") {
    const folder = parts[parts.length - 2] ?? "";
    if (parts[0] === "weekly-reports") return `Weekly-Quality-Report-${folder}${extension}`;
    if (parts[0] === "monthly-reports") return `Monthly-Quality-Report-${folder}${extension}`;
    if (parts[0] === "portfolio-summary") {
      const made = new Date(Number(folder));
      return Number.isNaN(made.getTime()) ? `Portfolio-Summary${extension}` : `Portfolio-Summary-${made.toISOString().slice(0, 10)}${extension}`;
    }
  }
  const clean = base.replace(/-\d{13}$/, "").replace(/-h[0-9a-f]{12}$/, "");
  return `${clean || base || "document"}${extension}`;
}
