import { describe, expect, it } from "vitest";
import { emailTask, escapeHtml, renderBrandedEmailHtml, renderNotificationEmailHtml, safeSitePath, emailLink } from "../render";
import { isTempPasswordExpired, tempPasswordExpiry, tempPasswordTtlMs, generateTempPassword } from "@/lib/projects/temp-password";
import { closeOverrideReasonError, describeCloseBlockers } from "@/lib/projects/close-helpers";

describe("notification email rendering", () => {
  it("escapes HTML in title/body and in the link attribute", () => {
    const html = renderNotificationEmailHtml({
      title: "t",
      body: '<img src=x onerror="alert(1)">',
      link: "/inspect/x?a=1&b=\"2\"",
      appUrl: "https://app.example/",
    });
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img");
    expect(html).toContain('href="https://app.example/inspect/x?a=1&amp;b=&quot;2&quot;"');
  });
  it("drops non-site links", () => {
    for (const l of ["https://evil.example", "//evil.example", "/\\evil", "javascript:alert(1)", "/a\nb"]) {
      expect(safeSitePath(l)).toBeNull();
    }
    expect(renderNotificationEmailHtml({ title: "t", link: "https://evil.example", appUrl: "https://a" })).not.toContain("evil.example");
    expect(escapeHtml("<&>\"'")).toBe("&lt;&amp;&gt;&quot;&#39;");
  });
});

describe("branded email wrapper", () => {
  it("has header, button, footer links and automated note", () => {
    const html = renderNotificationEmailHtml({ title: "Hello", body: "Body", link: "/inspect/x", appUrl: "https://app.example/" });
    expect(html).toContain("#6b1e2c");
    expect(html).toContain("https://app.example/inspect/x");
    expect(html).toContain("Help and support");
    expect(html).toContain("/privacy");
    expect(html).toContain("/terms");
    expect(html).toContain("automated message");
    expect(html).toContain("max-width:600px");
  });
  it("shows the start of the text as the inbox preview, unless one is given", () => {
    const preview = (html: string) => /<div style="display:none[^>]*>([^<]*)<\/div>/.exec(html)?.[1];
    const base = { title: "T", appUrl: "https://app.example" };
    expect(preview(renderBrandedEmailHtml({ ...base, bodyText: "  Line one\n\nline   two " }))).toBe("Line one line two");
    expect(preview(renderBrandedEmailHtml({ ...base, bodyText: "x".repeat(300) }))).toHaveLength(110);
    expect(preview(renderBrandedEmailHtml({ ...base, bodyText: "Body", preheader: "Given" }))).toBe("Given");
    expect(preview(renderBrandedEmailHtml({ ...base, bodyText: "<b>" }))).toBe("&lt;b&gt;");
    expect(preview(renderBrandedEmailHtml(base))).toBeUndefined();
  });
  it("says why the person got it, and names the button after the task", () => {
    const html = renderNotificationEmailHtml({ title: "Hold sign-off needed", body: "ITP-001", link: "/inspect/itps/1?activity=2", appUrl: "https://app.example" });
    expect(html).toContain("You got this email because your company signs off this activity.");
    expect(html).toContain(">Open and sign off</a>");
    expect(html.match(/border-radius:6px/g)).toHaveLength(1);
    const button = (title: string, link = "/inspect/ncrs/1") => emailTask(title, link).button;
    expect(button("Please review an ITP")).toBe("Review the ITP");
    expect(button("Handover certificate HC-001 issued")).toBe("Review and acknowledge");
    expect(button("Handover certificate HC-001 rejected")).toBe("Open the Data Book");
    expect(button("Minor NCR assigned to you")).toBe("Open the NCR");
    expect(button("Something else")).toBe("Open the NCR");
    expect(emailTask("Something else", null).reason).toBe("you work on this project in JAGS Assurance");
    expect(renderBrandedEmailHtml({ title: "T", appUrl: "", reason: "<b>x" })).toContain("because &lt;b&gt;x.");
  });
  it("escapes org brand and title, and rejects unsafe URLs", () => {
    const html = renderBrandedEmailHtml({
      title: "<b>x</b>",
      appUrl: "https://app.example",
      absoluteLink: "javascript:alert(1)",
      brand: { orgName: "<script>", orgLogoUrl: 'https://x/"onerror=1' },
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>x");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("onerror=1");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("temp password", () => {
  it("is long, random and expires", () => {
    expect(generateTempPassword()).toHaveLength(22);
    expect(generateTempPassword()).not.toBe(generateTempPassword());
    expect(tempPasswordTtlMs({ TEMP_PASSWORD_TTL_HOURS: "1" })).toBe(3_600_000);
    expect(tempPasswordTtlMs({})).toBe(72 * 3_600_000);
    const exp = tempPasswordExpiry(0, {});
    expect(isTempPasswordExpired(exp, 1000)).toBe(false);
    expect(isTempPasswordExpired(exp, 73 * 3_600_000)).toBe(true);
    expect(isTempPasswordExpired(null)).toBe(false);
  });
});

describe("close helpers (new blockers)", () => {
  it("lists unacknowledged handovers and pending revisions and demands a reason", () => {
    const blockers = describeCloseBlockers({
      openNcrs: 0, openPunch: 0, overdueHolds: 0, draftInspections: 0, unacknowledgedHandovers: 1, pendingItpRevisions: 2,
    });
    expect(blockers).toEqual(["1 issued handover awaiting client acknowledgement", "2 ITP revisions awaiting approval"]);
    expect(closeOverrideReasonError(blockers, "x")).toMatch(/reason/);
    expect(closeOverrideReasonError(blockers, "client signed off")).toBeNull();
    expect(closeOverrideReasonError([], "")).toBeNull();
  });
});

describe("the button of an approval email", () => {
  it("opens the page at its decision box, and keeps the rest of the link", () => {
    for (const title of ["Please review an ITP", "ITP A-1 revision 2 needs approval", "ITP ready for your acceptance", "Please accept or reject an NCR disposition", "Please decide on a correction request", "NCR awaiting verification", "Reminder: acknowledge handover HC-1"])
      expect(emailLink(title, "/inspect/x"), title).toBe("/inspect/x?do=decide");
    expect(emailLink("Handover certificate HC-1 issued", "/inspect/handover?q=HC-1#a")).toBe("/inspect/handover?q=HC-1&do=decide#a");
  });
  it("leaves other links alone, and never makes one leave the site", () => {
    expect(emailLink("NCR closed", "/inspect/ncrs/1")).toBe("/inspect/ncrs/1");
    expect(emailLink("Hold sign-off needed", "/inspect/itps/1?activity=2")).toBe("/inspect/itps/1?activity=2");
    expect(emailLink("Please review an ITP", "//evil.example")).toBeNull();
    expect(emailLink("Please review an ITP", null)).toBeNull();
  });
  it("is also given as a plain link", () => {
    const html = renderNotificationEmailHtml({ title: "Please review an ITP", body: "ITP-1", link: "/inspect/itps/1", appUrl: "https://app.example" });
    expect(html.match(/https:\/\/app\.example\/inspect\/itps\/1\?do=decide/g)).toHaveLength(3);
  });
});

describe("details in the email text", () => {
  it("become a table, escaped; other text stays as it is", () => {
    const html = renderBrandedEmailHtml({ title: "T", appUrl: "", bodyText: "ITP-1 — Weld\nPlanned date: Tue 5 January 2027\nPlace: <b>Block" });
    expect(html).toContain(">Planned date</td>");
    expect(html).toContain("&lt;b&gt;Block</td>");
    expect(renderBrandedEmailHtml({ title: "T", appUrl: "", bodyText: "One\nand two" })).toContain("One<br>and two");
  });
});
