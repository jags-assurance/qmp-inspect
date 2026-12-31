import { describe, expect, it } from "vitest";
import { visitDetails } from "@/lib/signoff/notice-text";
import { addDays, dateChangeProblem, daysFrom, groupJobs, isDay, jobStatus, parseView, workload, type PlannerJob } from "../logic";

const today = "2026-12-31";
const job = (itemId: string, plannedDate: string | null, over: Partial<PlannerJob> = {}): PlannerJob => ({ itemId, plannedDate, assigneeId: null, status: "not_started", ...over });

describe("planner days", () => {
  it("crosses a month, a year and a leap day", () => {
    expect(daysFrom("2026-12-31", 3)).toEqual(["2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });
  it("accepts only real days and known views", () => {
    expect([isDay("2026-02-30"), isDay("2026-2-3"), isDay(undefined), isDay("2026-02-28")]).toEqual([false, false, false, true]);
    expect([parseView("x"), parseView("today")]).toEqual(["week", "today"]);
  });
});

describe("groupJobs", () => {
  it("splits late, shown days and undated; finished work is never late or undated", () => {
    const g = groupJobs([job("late2", "2026-12-20"), job("late1", "2026-12-01"), job("doneLate", "2026-12-02", { status: "done" }), job("now", today), job("far", "2027-03-01"), job("none", null), job("doneNone", null, { status: "done" })], daysFrom(today, 7), today);
    expect(g.late.map((j) => j.itemId)).toEqual(["late1", "late2"]);
    expect(g.byDay.get(today)!.map((j) => j.itemId)).toEqual(["now"]);
    expect(g.undated.map((j) => j.itemId)).toEqual(["none"]);
  });
});

describe("jobStatus", () => {
  it("follows the latest inspection, or the sign-offs when there is no checklist", () => {
    expect(jobStatus({ hasChecklist: true, latest: { overall_result: null }, signoffs: [] })).toBe("in_progress");
    expect(jobStatus({ hasChecklist: true, latest: { overall_result: "fail" }, signoffs: [] })).toBe("failed");
    expect(jobStatus({ hasChecklist: true, latest: { overall_result: "partial" }, signoffs: [] })).toBe("done");
    expect(jobStatus({ hasChecklist: true, latest: null, signoffs: [{ status: "signed_off" }] })).toBe("not_started");
    expect(jobStatus({ hasChecklist: false, latest: null, signoffs: [{ status: "signed_off" }] })).toBe("done");
    expect(jobStatus({ hasChecklist: false, latest: null, signoffs: [] })).toBe("not_started");
  });
});

it("counts open jobs per person, nobody last", () => {
  expect(workload([job("a", today), job("b", today), job("c", today, { assigneeId: "u" }), job("d", today, { assigneeId: "u", status: "done" })])).toEqual([{ id: "u", count: 1 }, { id: "", count: 2 }]);
});

describe("dateChangeProblem", () => {
  const base = { from: "2027-01-05", to: "2027-01-08", reason: "Rain", today };
  it("needs a reason only when a date is moved", () => {
    expect(dateChangeProblem(base)).toBeNull();
    expect(dateChangeProblem({ ...base, reason: " " })).toMatch(/why/);
    expect(dateChangeProblem({ ...base, from: null, reason: "" })).toBeNull();
    expect(dateChangeProblem({ ...base, to: null })).toBeNull();
  });
  it("refuses the same, a past and an invalid date, and takes today", () => {
    expect(dateChangeProblem({ ...base, to: base.from })).toMatch(/already/);
    expect(dateChangeProblem({ ...base, to: "2026-12-30" })).toMatch(/passed/);
    expect(dateChangeProblem({ ...base, to: "2027-02-30" })).toMatch(/valid/);
    expect(dateChangeProblem({ ...base, to: today })).toBeNull();
  });
});

describe("visitDetails", () => {
  it("gives what, when, where and the project", () => {
    expect(visitDetails({ itpNumber: "ITP-4", activity: "Weld check", plannedDate: "2027-01-05", project: { name: "Tank", project_number: "P-1", site_location: "Block A" } })).toBe(
      "ITP-4 — Weld check\nPlanned date: Tue 5 January 2027\nProject: Tank (P-1)\nPlace: Block A"
    );
  });
  it("says when no date is set and leaves out an unknown place", () => {
    expect(visitDetails({ itpNumber: "ITP-4", activity: "A", plannedDate: null, project: { name: "Tank", site_location: " " } })).toBe("ITP-4 — A\nPlanned date: not set yet\nProject: Tank");
  });
});
