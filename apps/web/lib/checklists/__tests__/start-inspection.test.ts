import { beforeEach, describe, expect, it, vi } from "vitest";
import { formData, resetTestCtx, sessions } from "@/lib/test-utils/mock-supabase";

vi.mock("@/lib/supabase/server", async () => (await import("@/lib/test-utils/mock-supabase")).serverClientModule());
vi.mock("@/lib/auth/session", async () => (await import("@/lib/test-utils/mock-supabase")).sessionModule());
vi.mock("next/cache", async () => (await import("@/lib/test-utils/mock-supabase")).nextCacheModule());
const deferred = vi.hoisted(() => ({ tasks: [] as (() => unknown)[] }));
vi.mock("next/server", () => ({ after: (task: () => unknown) => void deferred.tasks.push(task) }));
const audit = vi.hoisted(() => ({ recordAuditEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/audit/log", () => audit);
const notify = vi.hoisted(() => ({ notifyInspectionStarted: vi.fn(async () => undefined), notifyInspectionPassed: vi.fn(async () => undefined) }));
vi.mock("../inspection-notifications", () => notify);
const exec = vi.hoisted(() => ({
  canExecuteItpItem: vi.fn(async () => true),
  getExecutingPartyTypes: vi.fn(async () => new Set<string>()),
  findProjectIdForItpItem: vi.fn(async () => "proj-1"),
}));
vi.mock("../execution-parties", () => exec);
const signoff = vi.hoisted(() => ({ canCompleteInspection: vi.fn(async () => true) }));
vi.mock("@/lib/signoff/actions", () => signoff);

import { startInspectionAction } from "../actions";

type Mock = ReturnType<typeof resetTestCtx>;
const gate = (over: Record<string, unknown> = {}) => ({
  id: "tpl-1",
  itp_item_id: "item-1",
  itp_items: { activity: "Welding", itp_sections: { itps: { status: "approved", itp_number: "ITP-1", projects: { id: "proj-1", name: "Plant" } } } },
  ...over,
});

describe("startInspectionAction", () => {
  let mock: Mock;
  let project: Record<string, unknown>;
  let template: Record<string, unknown>;
  let review: Record<string, unknown>;
  const run = (fields: Record<string, string> = {}) =>
    startInspectionAction({ error: null }, formData({ template_id: "tpl-1", itp_item_id: "item-1", project_id: "proj-1", location: "1.300000, 103.800000", ...fields }));
  const numbersTaken = () => mock.rpcCalls.filter((c) => c.name === "next_document_sequence").length;
  const expectNothingWritten = () => {
    expect(mock.writes()).toHaveLength(0);
    expect(numbersTaken()).toBe(0);
    expect(deferred.tasks).toHaveLength(0);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    deferred.tasks.length = 0;
    mock = resetTestCtx(sessions.inspector());
    exec.canExecuteItpItem.mockResolvedValue(true);
    signoff.canCompleteInspection.mockResolvedValue(true);
    project = { organization_id: "org-1", enforce_hold_blocks_start: true, organizations: { name: "Client Co" } };
    template = gate();
    review = { ai_generated: false, ai_confirmed_at: null };
    mock.on("projects", "select", () => ({ data: project }));
    mock.on("checklist_templates", "select", (c) => ({
      data: c.columns?.includes("ai_generated") ? review : c.columns === "version" ? { version: 3 } : template,
    }));
    mock.on("checklist_items", "select", { data: [{ id: "ci-1", item_number: "1", description: "Check", is_mandatory: true, sort_order: 1 }] });
    mock.on("inspection_records", "insert", { data: [{ id: "rec-1" }] });
    mock.onRpc("next_document_sequence", { data: 7 });
  });

  it("creates the record with its number, version and client name", async () => {
    expect(await run()).toEqual({ error: null });
    const [insert] = mock.writes("inspection_records", "insert");
    expect(insert.payload).toMatchObject({
      record_number: "ITP-1-INSP-7",
      project_name: "Plant",
      activity: "Welding",
      client_name: "Client Co",
      checklist_template_version: 3,
      inspector_id: "inspector-1",
      location: "1.300000, 103.800000",
    });
  });

  it("answers before the audit entry and notices are sent, then sends them", async () => {
    await run();
    expect(audit.recordAuditEvent).not.toHaveBeenCalled();
    expect(notify.notifyInspectionStarted).not.toHaveBeenCalled();
    for (const task of deferred.tasks) await task();
    expect(audit.recordAuditEvent).toHaveBeenCalledTimes(1);
    expect(notify.notifyInspectionStarted).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ recordId: "rec-1", recordNumber: "ITP-1-INSP-7" }));
  });

  it.each([
    ["no location", () => undefined, { location: "" }, /location is required/i],
    ["a caller who may not execute", () => void exec.canExecuteItpItem.mockResolvedValue(false), {}, /Only JAGS staff or the party assigned/],
    ["a checklist from another activity", () => void (template = gate({ itp_item_id: "item-2" })), {}, /does not belong/],
    ["an unconfirmed AI checklist", () => void (review = { ai_generated: true, ai_confirmed_at: null }), {}, /./],
    [
      "an ITP that is not approved",
      () => void (template = gate({ itp_items: { activity: "W", itp_sections: { itps: { status: "draft", itp_number: "ITP-1", projects: { id: "proj-1", name: "Plant" } } } } })),
      {},
      /hasn't been approved/,
    ],
    ["an open Hold", () => void signoff.canCompleteInspection.mockResolvedValue(false), {}, /open Hold/],
  ])("refuses %s without taking a number or writing", async (_name, arrange, fields, message) => {
    arrange();
    expect((await run(fields as Record<string, string>)).error).toMatch(message);
    expectNothingWritten();
  });

  it("refuses an activity already released by a live IRN", async () => {
    mock.on("inspection_records", "select", (c) =>
      c.columns?.includes("irns") ? { data: [{ id: "r0", record_number: "R-0", irns: [{ id: "i", voided_at: null }] }] } : undefined
    );
    expect((await run()).error).toMatch(/already passed and was released \(R-0\)/);
    expectNothingWritten();
  });

  it("resumes an open draft, even while a Hold is open", async () => {
    signoff.canCompleteInspection.mockResolvedValue(false);
    mock.on("inspection_records", "select", (c) => (c.columns === "id" && c.terminal === "maybeSingle" ? { data: { id: "draft-1" } } : undefined));
    expect(await run()).toEqual({ error: null });
    expectNothingWritten();
  });

  it("does not consult Holds when the project has switched that gate off", async () => {
    project.enforce_hold_blocks_start = false;
    signoff.canCompleteInspection.mockResolvedValue(false);
    expect(await run()).toEqual({ error: null });
    expect(signoff.canCompleteInspection).not.toHaveBeenCalled();
  });

  it("gives the number back when the insert fails", async () => {
    mock.on("inspection_records", "insert", { error: { code: "42501", message: "denied" } });
    expect((await run()).error).toMatch(/Could not start the inspection/);
    expect(mock.rpcCalls.some((c) => c.name === "release_document_sequence")).toBe(true);
    expect(deferred.tasks).toHaveLength(0);
  });

  it("still starts on a database without the version and geofence columns", async () => {
    mock.on("inspection_records", "insert", (c) =>
      "checklist_template_version" in (c.payload as object) ? { error: { code: "PGRST204", message: "column not found" } } : { data: [{ id: "rec-1" }] }
    );
    expect(await run()).toEqual({ error: null });
  });

  it("starts the independent checks together, not one after another", async () => {
    let release = () => {};
    exec.canExecuteItpItem.mockReturnValue(new Promise<boolean>((r) => (release = () => r(true))));
    const pending = run();
    await new Promise((r) => setTimeout(r, 5));
    const read = new Set(mock.calls.map((c) => c.table));
    expect([...read]).toEqual(expect.arrayContaining(["projects", "checklist_templates", "inspection_records"]));
    expect(signoff.canCompleteInspection).toHaveBeenCalled();
    expect(numbersTaken()).toBe(0);
    release();
    expect(await pending).toEqual({ error: null });
  });
});
