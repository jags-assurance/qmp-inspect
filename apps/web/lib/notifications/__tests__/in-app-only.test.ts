import { beforeEach, describe, expect, it, vi } from "vitest";

const outbox = vi.hoisted(() => ({ updates: [] as { values: Record<string, unknown>; filters: [string, unknown][] }[] }));
const send = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("next/server", () => ({ after: (fn: () => Promise<void>) => void fn() }));
vi.mock("../email", () => ({ sendNotificationEmail: send }));
vi.mock("../org-brand-email", () => ({ loadEmailOrgBrand: async () => undefined }));
vi.mock("@/lib/supabase/service", () => ({
  isServiceRoleConfigured: () => true,
  createSupabaseServiceRoleClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { email: "a@site.co", is_active: true } }) }) }),
      update: (values: Record<string, unknown>) => {
        const entry = { values, filters: [] as [string, unknown][] };
        outbox.updates.push(entry);
        const chain = { eq: (k: string, v: unknown) => (entry.filters.push([k, v]), chain), then: (r: (v: unknown) => void) => r({ error: null }) };
        return chain;
      },
    }),
  }),
}));

import { createNotification } from "../helpers";

const insert = vi.fn(async (_row: { id: string }) => ({ error: null }));
const client = { from: () => ({ insert }) } as unknown as Parameters<typeof createNotification>[0];
const params = { organizationId: "o", recipientUserId: "u", title: "T", link: "/inspect/ncrs/1" };

describe("in-app only notifications", () => {
  beforeEach(() => {
    outbox.updates.length = 0;
    send.mockClear();
    insert.mockClear();
    vi.stubEnv("RESEND_API_KEY", "test");
  });
  it("are written, and their queued email is cancelled", async () => {
    await createNotification(client, { ...params, inAppOnly: true });
    await new Promise((r) => setTimeout(r));
    expect(insert).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
    expect(outbox.updates[0].values.status).toBe("skipped");
    expect(outbox.updates[0].filters).toContainEqual(["notification_id", insert.mock.calls[0][0].id]);
  });
  it("others are still emailed", async () => {
    await createNotification(client, params);
    await new Promise((r) => setTimeout(r));
    expect(send).toHaveBeenCalledOnce();
  });
});
