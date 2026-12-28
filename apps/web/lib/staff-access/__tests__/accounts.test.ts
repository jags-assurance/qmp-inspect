import { beforeEach, describe, expect, it, vi } from "vitest";
import { formData, resetTestCtx, sessions, testCtx } from "@/lib/test-utils/mock-supabase";

vi.mock("@/lib/supabase/server", async () => (await import("@/lib/test-utils/mock-supabase")).serverClientModule());
vi.mock("@/lib/auth/session", async () => (await import("@/lib/test-utils/mock-supabase")).sessionModule());
vi.mock("next/cache", async () => (await import("@/lib/test-utils/mock-supabase")).nextCacheModule());
const audit = vi.hoisted(() => ({ recordAuditEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/audit/log", () => audit);
const authAdmin = vi.hoisted(() => ({ createUser: vi.fn(), deleteUser: vi.fn() }));
vi.mock("@/lib/supabase/service", async () => {
  const { testCtx } = await import("@/lib/test-utils/mock-supabase");
  return {
    isServiceRoleConfigured: () => true,
    createSupabaseServiceRoleClient: () => ({ from: testCtx.mock.client.from, auth: { admin: authAdmin } }),
  };
});

import { changeStaffRoleAction, createStaffAccountAction, type CreateStaffState } from "../accounts";

const initial: CreateStaffState = { error: null, tempPassword: null, email: null, expiresAt: null, emailStatus: null };
const create = (over: Record<string, string> = {}) =>
  createStaffAccountAction(initial, formData({ full_name: "New Person", email: "New@JAGS.test", staff_role: "inspector", ...over }));
const change = (over: Record<string, string> = {}) =>
  changeStaffRoleAction({ error: null, message: null }, formData({ user_id: "u-2", staff_role: "admin", ...over }));

let mock: ReturnType<typeof resetTestCtx>;
beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("RESEND_API_KEY", "");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mock = resetTestCtx(sessions.admin());
  audit.recordAuditEvent.mockClear();
  authAdmin.createUser.mockReset().mockResolvedValue({ data: { user: { id: "u-9" } }, error: null });
  authAdmin.deleteUser.mockReset().mockResolvedValue({ error: null });
});

describe("createStaffAccountAction", () => {
  it.each([["inspector"], ["external"]] as const)("refuses %s before doing anything", async (who) => {
    testCtx.session = sessions[who]();
    expect((await create()).error).toMatch(/Only a JAGS Admin/);
    expect(authAdmin.createUser).not.toHaveBeenCalled();
    expect(mock.calls).toHaveLength(0);
  });

  it("rejects a bad name, email or role", async () => {
    expect((await create({ full_name: " " })).error).toMatch(/full name/);
    expect((await create({ email: "nope" })).error).toMatch(/valid email/);
    expect((await create({ staff_role: "owner" })).error).toMatch(/Choose a role/);
    expect(authAdmin.createUser).not.toHaveBeenCalled();
  });

  it("refuses an email that already has an account", async () => {
    mock.on("users", "select", { data: { id: "u-1" } });
    expect((await create()).error).toMatch(/already exists/);
    expect(authAdmin.createUser).not.toHaveBeenCalled();
  });

  it("stops after too many logins in an hour", async () => {
    mock.on("audit_log", "select", { data: null, count: 20 });
    expect((await create()).error).toMatch(/Too many/);
    expect(authAdmin.createUser).not.toHaveBeenCalled();
  });

  it("creates a login that must change its password, with the chosen role and no access grant", async () => {
    const res = await create();
    expect(res).toMatchObject({ error: null, email: "new@jags.test", emailStatus: "not_configured" });
    const sent = authAdmin.createUser.mock.calls[0][0];
    expect(sent.password).toBe(res.tempPassword);
    expect(sent.app_metadata.must_change_password).toBe(true);
    expect(mock.writes("users", "update")[0]).toMatchObject({
      payload: { is_jags_staff: true, staff_role: "inspector", must_change_password: true },
      filters: [["eq", "id", "u-9"]],
    });
    expect(mock.writes("access_grants")).toHaveLength(0);
    expect(JSON.stringify(audit.recordAuditEvent.mock.calls)).not.toContain(res.tempPassword);
    expect(audit.recordAuditEvent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ action: "staff_account_created" }));
  });

  it.each([[{ error: { message: "boom" } }], [{ data: [] }]])("deletes the login again when the profile step fails", async (result) => {
    mock.on("users", "update", result);
    const res = await create();
    expect(res.error).toMatch(/nothing was created/);
    expect(res.tempPassword).toBeNull();
    expect(authAdmin.deleteUser).toHaveBeenCalledWith("u-9");
    expect(audit.recordAuditEvent).not.toHaveBeenCalled();
  });

  it("says so when the half-made login could not be removed", async () => {
    mock.on("users", "update", { error: { message: "boom" } });
    authAdmin.deleteUser.mockResolvedValue({ error: { message: "down" } });
    expect((await create()).error).toMatch(/Deactivate it by email/);
  });
});

describe("changeStaffRoleAction", () => {
  const target = (over: Record<string, unknown> = {}) => ({ id: "u-2", full_name: "B", email: "b@x.test", is_jags_staff: true, staff_role: "inspector", ...over });

  it("refuses an inspector, and an admin's own account", async () => {
    testCtx.session = sessions.inspector();
    expect((await change()).error).toMatch(/Only a JAGS Admin/);
    testCtx.session = sessions.admin();
    expect((await change({ user_id: "admin-1", staff_role: "inspector" })).error).toMatch(/your own role/);
    expect(mock.calls).toHaveLength(0);
  });

  it("refuses an account that is not staff, or already has the role", async () => {
    mock.on("users", "select", { data: target({ is_jags_staff: false }) });
    expect((await change()).error).toMatch(/not a JAGS staff account/);
    mock.on("users", "select", { data: target({ staff_role: null }) });
    expect((await change()).error).toMatch(/already a JAGS Admin/);
    expect(mock.writes()).toHaveLength(0);
  });

  it("changes the role and records it", async () => {
    mock.on("users", "select", { data: target() });
    expect(await change()).toEqual({ error: null, message: "B is now a JAGS Admin." });
    expect(mock.writes("users", "update")[0].payload).toEqual({ staff_role: "admin" });
    expect(audit.recordAuditEvent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ changes: { from: "inspector", to: "admin" } }));
  });

  it("explains the last-admin refusal and does not record a change that did not happen", async () => {
    mock.on("users", "select", { data: target({ staff_role: "admin" }) });
    mock.on("users", "update", { error: { message: "This is the last active JAGS Admin with global access" } });
    expect((await change({ staff_role: "inspector" })).error).toMatch(/last active JAGS Admin/);
    mock.on("users", "update", { data: [] });
    expect((await change({ staff_role: "inspector" })).error).toMatch(/Could not change/);
    expect(audit.recordAuditEvent).not.toHaveBeenCalled();
  });
});
