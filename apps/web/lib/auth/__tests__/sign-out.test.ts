import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ signOut: vi.fn(async () => ({ error: null })), redirect: vi.fn() }));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    h.redirect(url);
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }), signOut: h.signOut } }),
}));
vi.mock("@/lib/supabase/service", () => ({ isServiceRoleConfigured: () => false, createSupabaseServiceRoleClient: () => ({}) }));
vi.mock("@/lib/audit/log", () => ({ recordAuditEvent: vi.fn(async () => undefined) }));

import { signOutAction } from "../actions";

describe("signing out", () => {
  beforeEach(() => {
    h.signOut.mockClear();
    h.redirect.mockClear();
  });

  it("Log out ends the session and goes to the login page", async () => {
    await expect(signOutAction()).rejects.toThrow("NEXT_REDIRECT:/login");
    expect(h.signOut).toHaveBeenCalledTimes(1);
    expect(h.redirect).toHaveBeenCalledWith("/login");
  });
});
