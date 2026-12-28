import { describe, expect, it } from "vitest";
import { downloadFileName } from "../download-name";

describe("downloadFileName", () => {
  it("drops the content tag and timestamp but keeps the document number, attempt and revision", () => {
    expect(downloadFileName("inspections/x/KPI-JAGS-ITP-001-INSP-1-attemptA-rev1-h123af39d3bfb-1798369501584.pdf")).toBe("KPI-JAGS-ITP-001-INSP-1-attemptA-rev1.pdf");
    expect(downloadFileName("databooks/x/DB-001-1798369501584.pdf")).toBe("DB-001.pdf");
  });
  it("leaves a document number that only looks similar alone", () => {
    expect(downloadFileName("ncrs/x/NCR-2026-001.pdf")).toBe("NCR-2026-001.pdf");
  });
  it("names report packs by kind and period, for the PDF and the spreadsheet", () => {
    expect(downloadFileName("weekly-reports/org/2026-12-21/report-pack.pdf")).toBe("Weekly-Quality-Report-2026-12-21.pdf");
    expect(downloadFileName("monthly-reports/org/projects/p/2026-12/report-pack.xlsx")).toBe("Monthly-Quality-Report-2026-12.xlsx");
    expect(downloadFileName("portfolio-summary/user/1798369501584/report-pack.pdf")).toMatch(/^Portfolio-Summary-\d{4}-\d{2}-\d{2}\.pdf$/);
  });
  it("never returns an empty name", () => {
    expect(downloadFileName("")).toBe("document");
  });
});
