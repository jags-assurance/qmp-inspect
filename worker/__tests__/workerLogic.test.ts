import { describe, it, expect } from "vitest";
import {
  daysUntil,
  calibrationStatus,
  welderStatus,
  personnelStatus,
  calibrationLabel,
  qualificationLabel,
  fmtDmy,
} from "../src/jobs/registerStatus";
import * as webStatus from "../../apps/web/lib/registers/status";
import { formatLocation } from "../src/jobs/inspectionReportTemplate";

const TODAY = new Date(Date.UTC(2026, 5, 15));
const plus = (n: number) => new Date(TODAY.getTime() + n * 86_400_000).toISOString().slice(0, 10);

describe("worker registerStatus", () => {
  it("windows match the web implementation exactly (drift guard)", () => {
    for (let d = -3; d <= 95; d++) {
      const s = plus(d);
      expect(daysUntil(s, TODAY)).toBe(webStatus.daysUntil(s, TODAY));
      const c = calibrationStatus(s, TODAY);
      expect(c === "soon" ? "due_soon" : c).toBe(webStatus.computeCalibrationStatus(s, TODAY));
      const w = welderStatus(s, TODAY);
      expect(w === "soon" ? "expiring" : w).toBe(webStatus.computeWelderStatus(s, TODAY));
      const p = personnelStatus(s, TODAY);
      expect(p === "soon" ? "expiring_soon" : p).toBe(webStatus.computePersonnelCertificationStatus(s, TODAY));
    }
  });
  it("boundaries", () => {
    expect(calibrationStatus(plus(30), TODAY)).toBe("soon");
    expect(calibrationStatus(plus(31), TODAY)).toBe("valid");
    expect(calibrationStatus(plus(-1), TODAY)).toBe("expired");
    expect(welderStatus(plus(90), TODAY)).toBe("soon");
    expect(welderStatus(plus(91), TODAY)).toBe("valid");
  });
  it("labels", () => {
    expect(calibrationLabel("expired")).toBe("Calibration expired");
    expect(calibrationLabel("soon")).toBe("Due within 30 days");
    expect(calibrationLabel("valid")).toBe("In calibration");
    expect(qualificationLabel("soon")).toBe("Expiring within 90 days");
    expect(qualificationLabel("valid")).toBe("Qualified");
  });
  it("fmtDmy", () => {
    expect(fmtDmy(null)).toBe("—");
    expect(fmtDmy("2026-06-05")).toBe("05-06-2026");
    expect(fmtDmy("2026-06-05T23:00:00Z")).toBe("05-06-2026");
    expect(fmtDmy("garbage")).toBe("garbage");
  });
});

describe("worker inspection formatLocation", () => {
  it("null/empty", () => {
    expect(formatLocation(null)).toBeNull();
    expect(formatLocation("")).toBeNull();
  });
  it("coordinates and last-pair behaviour", () => {
    expect(formatLocation("12.971599, 77.594566")).toBe("Lat 12.971599, Long 77.594566");
    expect(formatLocation("Plot 1.5, 2.5 (13.0, 80.25)")).toBe("Lat 13.0, Long 80.25");
  });
  it("preset name unchanged", () => {
    expect(formatLocation("Tank Farm")).toBe("Tank Farm");
  });
});
