import { describe, expect, it } from "vitest";
import { NOTIFICATION_HEAD_START_MS, pastHeadStart, renderNotificationEmailHtml, resolveRecipient } from "../src/notificationEmail";

const now = Date.parse("2026-12-01T10:00:00Z");

describe("worker notification emails", () => {
  it("renders like the web path: escaped text and a same-site link only", () => {
    const html = renderNotificationEmailHtml({ title: "T", body: "<b>x</b>", link: "/inspect/ncrs/1", appUrl: "https://app.test/" });
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).toContain('href="https://app.test/inspect/ncrs/1"');
    expect(html).toContain(">Open the NCR</a>");
    expect(html).toContain("https://app.test/jags-logo.png");
    const unsafe = renderNotificationEmailHtml({ title: "Title", body: " ", link: "//evil.com", appUrl: "https://app.test" });
    expect(unsafe).not.toContain("evil.com");
    expect(unsafe).not.toContain("Open in JAGS Assurance</a>");
  });

  it("leaves rows inside the 2-minute head start to the web app", () => {
    expect(pastHeadStart(new Date(now - NOTIFICATION_HEAD_START_MS + 1000).toISOString(), now)).toBe(false);
    expect(pastHeadStart(new Date(now - NOTIFICATION_HEAD_START_MS).toISOString(), now)).toBe(true);
  });

  it("resolves the address from the row, else the user, and skips inactive users", () => {
    expect(resolveRecipient(null, { email: "a@b.co", is_active: true })).toEqual({ send: true, email: "a@b.co" });
    expect(resolveRecipient("x@y.co", { email: "a@b.co", is_active: true })).toEqual({ send: true, email: "x@y.co" });
    expect(resolveRecipient(null, { email: "a@b.co", is_active: false }).send).toBe(false);
    expect(resolveRecipient(null, null).send).toBe(false);
  });
});

describe("fake recipient addresses", () => {
  it("are skipped, real ones are sent", () => {
    expect(resolveRecipient("client@meridian.demo", { email: "client@meridian.demo", is_active: true }).send).toBe(false);
    expect(resolveRecipient(null, { email: "admin@jagsassurance.local", is_active: true }).send).toBe(false);
    expect(resolveRecipient(null, { email: "qa@example.test", is_active: true }).send).toBe(false);
    expect(resolveRecipient(null, { email: "harish.varri@hrud.ai", is_active: true })).toEqual({ send: true, email: "harish.varri@hrud.ai" });
  });
});
