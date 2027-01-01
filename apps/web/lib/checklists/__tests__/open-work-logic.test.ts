import { describe, expect, it } from "vitest";
import { inspectionStates, type InspectionAttempt } from "../open-work-logic";

const at = (day: number, overall_result: string | null, inspector_id = "u1"): InspectionAttempt => ({ checklist_template_id: "t", overall_result, inspector_id, created_at: `2026-01-0${day}T00:00:00Z` });
const status = (...attempts: InspectionAttempt[]) => inspectionStates(attempts).get("t")?.status;

describe("inspectionStates", () => {
  it("keeps a failed inspection open until a later one passes, in whatever order the rows arrive", () => {
    expect(status(at(1, "fail"))).toBe("failed");
    expect(status(at(2, "pass"), at(1, "fail"))).toBe("done");
    expect(status(at(1, "pass"), at(2, "fail"))).toBe("failed");
    expect(status(at(1, "partial"))).toBe("done");
  });
  it("lets an inspection that is under way win, and says whose it is", () => {
    expect(status(at(1, null), at(2, "fail"))).toBe("in_progress");
    expect(inspectionStates([at(1, "fail", "a"), at(2, null, "b")]).get("t")).toEqual({ status: "in_progress", inspectorId: "b" });
  });
  it("knows nothing about a checklist without an inspection", () => {
    expect(inspectionStates([]).size).toBe(0);
  });
});
