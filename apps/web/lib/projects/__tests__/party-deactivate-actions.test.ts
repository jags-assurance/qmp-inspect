import { beforeEach, describe, expect, it, vi } from "vitest";
import { formData, resetTestCtx, sessions, testCtx } from "@/lib/test-utils/mock-supabase";

vi.mock("@/lib/supabase/server", async () => (await import("@/lib/test-utils/mock-supabase")).serverClientModule());
vi.mock("@/lib/auth/session", async () => (await import("@/lib/test-utils/mock-supabase")).sessionModule());
vi.mock("next/cache", async () => (await import("@/lib/test-utils/mock-supabase")).nextCacheModule());
vi.mock("next/navigation", async () => (await import("@/lib/test-utils/mock-supabase")).nextNavigationModule());
const audit = vi.hoisted(() => ({ recordAuditEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/audit/log", () => audit);
const notify = vi.hoisted(() => ({ createNotification: vi.fn(async (_client: unknown, _params: { recipientUserId: string; inAppOnly?: boolean }) => true) }));
vi.mock("@/lib/notifications/helpers", () => notify);
vi.mock("@/lib/ai/gate", () => ({ assertAiAllowed: vi.fn() }));
vi.mock("@/lib/ai/config", () => ({ aiErrorMessage: () => "ai error" }));
vi.mock("@/lib/ai/log", () => ({ logAiUsage: vi.fn() }));
vi.mock("@/lib/ai/cache", () => ({ findCachedAiResponse: vi.fn(), hashAiCacheInput: vi.fn() }));
vi.mock("@/lib/ai/gemini-provider", () => ({ geminiProvider: {}, getGeminiModel: () => "m", PROMPT_VERSIONS: {}, withGeminiUsage: vi.fn() }));

import { deactivateAllProjectPartiesAction, deactivateProjectPartyAction } from "../actions";

const state = { error: null };

function seed() {
  const mock = resetTestCtx(sessions.admin());
  mock.on("project_parties", "select", { data: [
    { id: "p1", user_id: "main", party_type: "main_contractor", is_active: false },
    { id: "p2", user_id: "other", party_type: "client", is_active: true },
  ] });
  mock.on("project_party_members", "select", { data: [
    { project_party_id: "p1", user_id: "second" },
    { project_party_id: "p1", user_id: "other" },
  ] });
  mock.on("projects", "select", { data: { organization_id: "org-1" } });
  mock.on("users", "select", { data: [] });
  return mock;
}

describe("deactivating a company", () => {
  beforeEach(() => audit.recordAuditEvent.mockClear());

  it("removes the access of its added people too, and keeps someone still active through another company", async () => {
    const mock = seed();
    expect(await deactivateProjectPartyAction(state, formData({ project_party_id: "p1", project_id: "proj-1" }))).toEqual({ error: null });
    const removed = JSON.stringify(mock.calls.filter((c) => c.table === "access_grants"));
    expect(removed).toContain("main");
    expect(removed).toContain("second");
    expect(removed).not.toContain("other");
  });

  it("tells the admin when access could not be removed", async () => {
    const mock = seed();
    mock.on("access_grants", "delete", { error: { message: "refused" } });
    expect((await deactivateProjectPartyAction(state, formData({ project_party_id: "p1", project_id: "proj-1" }))).error).toMatch(/access could not be removed/);
    expect((await deactivateAllProjectPartiesAction(state, formData({ project_id: "proj-1" }))).error).toMatch(/access could not be removed/);
  });

  it("is for a JAGS Admin only", async () => {
    const mock = seed();
    testCtx.session = sessions.inspector();
    expect((await deactivateProjectPartyAction(state, formData({ project_party_id: "p1", project_id: "proj-1" }))).error).toMatch(/Only a JAGS Admin/);
    expect(mock.calls).toHaveLength(0);
  });
});
