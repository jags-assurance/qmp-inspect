import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextBookNumber, finishRemaining } from "../finish";
import { dataBookGates } from "@/lib/databook/gates";
import type { DataBookReadiness } from "@/lib/databook/readiness";
import { resetTestCtx, sessions } from "@/lib/test-utils/mock-supabase";

vi.mock("@/lib/supabase/server", async () => (await import("@/lib/test-utils/mock-supabase")).serverClientModule());
vi.mock("@/lib/auth/session", async () => (await import("@/lib/test-utils/mock-supabase")).sessionModule());
const deps = vi.hoisted(() => ({ readiness: vi.fn(), summary: vi.fn(), status: vi.fn(), create: vi.fn(), compile: vi.fn() }));
vi.mock("@/lib/databook/readiness", () => ({ computeDataBookReadiness: deps.readiness }));
vi.mock("@/lib/projects/actions", () => ({ getProjectCloseSummaryAction: deps.summary, updateProjectStatusAction: deps.status }));
vi.mock("@/lib/databook/actions", () => ({ createDataBookAction: deps.create, compileDataBookAction: deps.compile }));

import { finishProjectAction, getFinishCheckAction } from "../finish-actions";

const P = "proj-1";
const cat = (ready: number, total: number) => ({ label: "", ready, total, percentage: total === 0 ? 100 : Math.floor((ready / total) * 100) });
const ready = (over: Partial<Record<keyof DataBookReadiness, unknown>> = {}): DataBookReadiness =>
  ({
    itps: cat(2, 2), inspectionRecords: cat(3, 3), checklists: cat(3, 3), calibrationRegister: cat(0, 0), welderRegister: cat(0, 0),
    personnelRegister: cat(0, 0), materialRegister: cat(0, 0), standaloneAssignments: cat(0, 0), ncrs: cat(1, 1), activitiesExecuted: cat(3, 3),
    holdPoints: cat(1, 1), handoverCertificate: cat(0, 0), openPunchItems: 0, overallPercentage: 100, isReady: true, ...over,
  }) as DataBookReadiness;
const counts = { openNcrs: 0, openPunch: 0, overdueHolds: 0, draftInspections: 0, unacknowledgedHandovers: 0, pendingItpRevisions: 0 };
const finish = () => {
  const f = new FormData();
  f.set("project_id", P);
  return finishProjectAction({ error: null, remaining: [], done: false }, f);
};

describe("finish rules", () => {
  it("asks for the documents and measurements that are missing", () => {
    const none = { openNcrs: 0, openPunch: 0, overdueHolds: 0, draftInspections: 0, unacknowledgedHandovers: 0, pendingItpRevisions: 0 };
    expect(finishRemaining([], none, "p1")).toEqual([]);
    expect(finishRemaining([], none, "p1", 2)).toEqual([{ label: "Activities with no document or measurement attached", detail: "2 outstanding", href: "/inspect/projects/p1?tab=itps" }]);
  });

  it("lists every open item once, with a link", () => {
    const list = finishRemaining(dataBookGates(ready({ ncrs: cat(1, 2), openPunchItems: 3 }), P), { ...counts, draftInspections: 1 }, P);
    expect(list.map((r) => r.label)).toEqual(["NCRs closed", "Punch list has zero open items", "Inspections started but not finished"]);
    expect(list.every((r) => r.href.includes(P))).toBe(true);
  });
  it("an empty project is not finished", () => {
    expect(finishRemaining(dataBookGates(ready({ itps: cat(0, 0) }), P), counts, P)).toHaveLength(1);
  });
  it("picks a free book number", () => {
    expect(nextBookNumber([])).toBe("DB-001");
    expect(nextBookNumber(["db-002"])).toBe("DB-003");
    expect(nextBookNumber(["QDB-A"])).toBe("DB-002");
  });
});

describe("finishProjectAction", () => {
  let mock: ReturnType<typeof resetTestCtx>;
  beforeEach(() => {
    mock = resetTestCtx(sessions.admin());
    deps.readiness.mockReset().mockResolvedValue(ready());
    deps.summary.mockReset().mockResolvedValue({ ...counts, blockers: [] });
    for (const f of [deps.status, deps.create, deps.compile]) f.mockReset().mockResolvedValue({ error: null });
    mock.on("projects", "select", { data: { status: "active" } });
    mock.on("data_books", "select", (c) => ({ data: c.filters.some((f) => f[1] === "status" && f[2] === "draft") ? { id: "book-1" } : [] }));
  });

  it("completes the project, starts the book and compiles it without an override", async () => {
    expect(await finish()).toEqual({ error: null, remaining: [], done: true });
    expect(deps.status.mock.calls[0][1].get("status")).toBe("completed");
    expect(deps.create.mock.calls[0][1].get("book_number")).toBe("DB-001");
    expect(deps.compile.mock.calls[0][1].get("data_book_id")).toBe("book-1");
    expect(deps.compile.mock.calls[0][1].get("override")).toBe("false");
  });
  it("changes nothing while something is open", async () => {
    deps.readiness.mockResolvedValue(ready({ openPunchItems: 1 }));
    const res = await finish();
    expect(res.done).toBe(false);
    expect(res.remaining).toHaveLength(1);
    expect(deps.status).not.toHaveBeenCalled();
    expect(deps.create).not.toHaveBeenCalled();
  });
  it("changes nothing when the check itself fails", async () => {
    deps.readiness.mockRejectedValue(new Error("timeout"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await finish()).error).toMatch(/Nothing was changed/);
    expect(deps.status).not.toHaveBeenCalled();
  });
  it("skips steps already done, so it can be pressed again", async () => {
    mock.on("projects", "select", { data: { status: "completed" } });
    mock.on("data_books", "select", { data: [{ id: "b9", book_number: "DB-001", status: "draft" }] });
    expect((await finish()).done).toBe(true);
    expect(deps.status).not.toHaveBeenCalled();
    expect(deps.create).not.toHaveBeenCalled();
    expect(deps.compile.mock.calls[0][1].get("data_book_id")).toBe("b9");
  });
  it("does not start a revision of an issued book by itself", async () => {
    mock.on("data_books", "select", { data: [{ id: "b9", book_number: "DB-001", status: "issued" }] });
    expect((await finish()).error).toMatch(/already issued/);
    expect(deps.status).not.toHaveBeenCalled();
  });
  it("stops when the project could not be closed", async () => {
    deps.status.mockResolvedValue({ error: "no" });
    expect((await finish()).error).toBe("no");
    expect(deps.create).not.toHaveBeenCalled();
  });
  it("is for JAGS Admins only", async () => {
    resetTestCtx(sessions.external());
    expect((await getFinishCheckAction(P)).error).toMatch(/Only a JAGS Admin/);
    expect((await finish()).error).toMatch(/Only a JAGS Admin/);
    expect(deps.status).not.toHaveBeenCalled();
  });
});
