import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const h = vi.hoisted(() => ({ getUser: vi.fn(), getClaims: vi.fn(), signOut: vi.fn(async () => ({ error: null })) }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getUser: h.getUser, getClaims: h.getClaims, signOut: h.signOut },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { must_change_password: false, is_active: true } }) }) }) }),
  }),
}));

import { proxy } from "@/proxy";
import { isPassingAuthFailure } from "../auth-check";

const DAY = 24 * 3_600_000;
const user = (daysAgo: number, meta: Record<string, unknown> = {}) => ({
  data: { user: { id: "u1", last_sign_in_at: new Date(Date.now() - daysAgo * DAY).toISOString(), app_metadata: meta } },
  error: null,
});
const none = (error: unknown) => ({ data: { user: null }, error });
const open = () => proxy(new NextRequest("https://app.test/inspect/ncrs?status=open"));

describe("who gets signed out", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv("SESSION_COOKIE_SECRET", "test");
    vi.stubEnv("SESSION_MAX_HOURS", "");
    vi.stubEnv("SESSION_INACTIVITY_HOURS", "");
    h.getUser.mockReset();
    h.signOut.mockClear();
  });

  it("stays signed in however long ago the sign-in was", async () => {
    h.getUser.mockResolvedValue(user(200));
    const res = await open();
    expect(res.headers.get("location")).toBeNull();
    expect(h.signOut).not.toHaveBeenCalled();
  });

  it("a deactivated account is still signed out", async () => {
    h.getUser.mockResolvedValue(user(1, { deactivated: true }));
    expect((await open()).headers.get("location")).toContain("error=deactivated");
    expect(h.signOut).toHaveBeenCalledTimes(1);
  });

  it("someone with no session goes to the login page", async () => {
    h.getUser.mockResolvedValue(none({ name: "AuthSessionMissingError", status: 400 }));
    expect((await open()).headers.get("location")).toContain("/login?next=");
    expect(h.getUser).toHaveBeenCalledTimes(1);
  });

  it("one dropped check is retried and nobody notices", async () => {
    h.getUser.mockResolvedValueOnce(none({ name: "AuthRetryableFetchError", status: 0 })).mockResolvedValue(user(1));
    const res = await open();
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("an unreachable Auth server never sends people to login, and never lets the page through", async () => {
    h.getUser.mockResolvedValue(none({ name: "AuthRetryableFetchError", status: 503 }));
    const res = await open();
    expect(res.status).toBe(503);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(await res.text()).toContain("You are still signed in");
    expect(h.signOut).not.toHaveBeenCalled();
  });

  it("an owner can switch a limit back on with the env setting", async () => {
    vi.stubEnv("SESSION_MAX_HOURS", "24");
    h.getUser.mockResolvedValue(user(2));
    expect((await open()).headers.get("location")).toContain("error=session_expired");
  });
});

it("tells a passing failure from a real sign-out", () => {
  expect(isPassingAuthFailure({ name: "AuthApiError", status: 429 })).toBe(true);
  expect(isPassingAuthFailure({ name: "AuthApiError", status: 403, code: "session_not_found" })).toBe(false);
  expect(isPassingAuthFailure({ name: "AuthApiError", status: 400, code: "refresh_token_not_found" })).toBe(false);
  expect(isPassingAuthFailure(null)).toBe(false);
});
