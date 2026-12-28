import { describe, expect, it } from "vitest";
import {
  brandLogos,
  docDate,
  documentHtml,
  documentPalette,
  documentPdfOptions,
  sentenceCase,
  signatureGrid,
  type DocumentIdentity,
} from "../src/jobs/documentDesign";
import { buildInspectionReportHtml, inspectionReportIdentity, type InspectionReportData } from "../src/jobs/inspectionReportTemplate";
import { inlineLogo } from "../src/jobs/printDocument";

const logoUrl = "data:image/png;base64,AAAA";
const base: DocumentIdentity = {
  documentType: "Inspection Release Note",
  subject: "Acme <b> · Plant",
  docNo: "IRN-1",
  revision: "2",
  date: "27 Dec 2026",
  status: "Released",
  organizationName: "Acme",
  contentHash: "a".repeat(64),
  generatedAt: new Date("2026-12-27T11:04:00Z"),
};
const branded = (engagementMode: "jags_led" | "co_branded" | "white_label", extra = {}) => ({ engagementMode, logoUrl, ...extra });
import { drawnSignatureCard, ncrSignatureCards, partySignatureCards, type NcrSignatureInput, type Person, type SignoffRow } from "../src/jobs/signatureCards";

const parties = [
  { id: "c", party_type: "client", name: "Acme" },
  { id: "m", party_type: "main_contractor", name: "Builder" },
  { id: "t", party_type: "tpi_lab", name: "Lab" },
];
const required = [
  { project_party_id: "c", intervention: "W" },
  { project_party_id: "t", intervention: "H" },
];
const people = new Map<string, Person>([
  ["client-user", { name: "Suresh", isStaff: false, organisation: "Acme" }],
  ["staff", { name: "Hari", isStaff: true, organisation: "JAGS Assurance" }],
]);
const signoff = (project_party_id: string, intervention: string, signed_off_by: string, on_behalf_reason: string | null = null): SignoffRow => ({
  project_party_id, intervention, signed_off_by, on_behalf_reason, status: "signed_off", signed_off_at: "2026-12-26T10:00:00Z",
});

describe("shared document design", () => {
  it("repeats number, revision, date and status in the title block, and pages and seal in the footer", () => {
    const o = documentPdfOptions(base);
    for (const text of ["Inspection Release Note", "IRN-1", "27 Dec 2026", "Released", "Acme &lt;b&gt; · Plant"]) expect(o.headerTemplate).toContain(text);
    for (const text of ["pageNumber", "totalPages", "Content seal AAAA-AAAA", "27 Dec 2026, 11:04 UTC"]) expect(o.footerTemplate).toContain(text);
  });

  it("shows the logos the engagement mode asks for", () => {
    const alts = (branding: DocumentIdentity["branding"]) => brandLogos({ organizationName: "Acme", branding }).map((l) => l.alt);
    expect(alts(undefined)).toEqual(["JAGS Assurance"]);
    expect(alts(branded("jags_led"))).toEqual(["JAGS Assurance"]);
    expect(alts(branded("co_branded"))).toEqual(["JAGS Assurance", "Acme logo"]);
    expect(alts(branded("white_label"))).toEqual(["Acme logo"]);
    expect(alts({ engagementMode: "white_label", logoUrl: null })).toEqual(["JAGS Assurance"]);
    expect(documentPdfOptions({ ...base, branding: branded("white_label") }).footerTemplate).toContain("Powered by JAGS Assurance");
  });

  it("uses the client's colours, and keeps text readable when they are pale or invalid", () => {
    expect(documentPalette(branded("co_branded", { brandPrimaryColor: "#0b5cab" }))).toMatchObject({ primary: "#0b5cab", onPrimary: "#ffffff", heading: "#0b5cab" });
    const pale = documentPalette(branded("co_branded", { brandPrimaryColor: "#ffee99" }));
    expect(pale.onPrimary).not.toBe("#ffffff");
    expect(pale.heading).not.toBe("#ffee99");
    expect(documentPalette(branded("co_branded", { brandPrimaryColor: "red;}" })).primary).toBe(documentPalette().primary);
  });

  it("prints a signature only when there is one, and never infers it from a name and date", () => {
    const unsigned = signatureGrid([{ role: "Witness", name: "A <b>", date: "2026-12-27" }]);
    expect(unsigned).toContain("A &lt;b&gt;");
    expect(unsigned).toContain('Signature</span><span class="v"></span>');
    expect(signatureGrid([{ role: "R", recorded: "Signed off electronically" }])).toContain("Signed off electronically");
    expect(signatureGrid([{ role: "R", signature: 'data:image/svg+xml;base64,AAAA" onload="x' }])).not.toContain("<img");
  });

  it("formats dates and labels the same way everywhere", () => {
    expect(docDate("2026-12-27")).toBe("27 Dec 2026");
    expect(sentenceCase("major_ncr")).toBe("Major NCR");
    expect(documentHtml({ title: "<x>", body: "" })).toContain("<title>&lt;x&gt;</title>");
  });

  it("falls back to no client logo when it cannot be fetched", async () => {
    expect(await inlineLogo("http://127.0.0.1:9/none.png")).toBeNull();
  });

  it("prints how each party signed on the report", () => {
    const data = {
      recordNumber: "INS-1", activity: "Check", projectName: "P", inspectionDate: "2026-12-27", overallResult: "pass", results: [], photos: [], generatedAt: base.generatedAt, organizationName: "Acme",
      approvals: partySignatureCards(parties, required, [signoff("c", "W", "client-user"), signoff("t", "H", "staff", "Laboratory has no login yet")], people),
    } as unknown as InspectionReportData;
    const html = buildInspectionReportHtml(data);
    expect(html.match(/Signed off electronically in QMP Inspect/g)?.length).toBe(1);
    expect(html).toContain("Signed by JAGS on behalf of this party. Reason: Laboratory has no login yet");
    expect(html).toContain("Hari (JAGS)");
    expect(html).toContain("Not required for this activity");
    expect(inspectionReportIdentity({ ...data, overallResult: null }).status).toBe("Draft");
  });

  it("summarises many failures and does not call a failed item not applicable", () => {
    const html = buildInspectionReportHtml({
      recordNumber: "INS-1", activity: "Check", projectName: "P", inspectionDate: "2026-12-27", overallResult: "partial", photos: [], approvals: [], generatedAt: base.generatedAt,
      results: ["1", "2", "3", "4"].map((itemNumber) => ({ itemNumber, description: "Check", result: "no", comment: null })),
    } as unknown as InspectionReportData);
    expect(html).toContain("4 items did not pass (items 1, 2, 3, 4)");
    expect(html).toContain("One or more inspected items did not comply");
    expect(html).not.toContain("not applicable");
  });
});

describe("signature cards", () => {
  const card = (rows: SignoffRow[], req: typeof required | null = required) => Object.fromEntries(partySignatureCards(parties, req, rows, people).map((c) => [c.role, c]));

  it("tells apart signed, signed on behalf, awaited and not required", () => {
    const c = card([signoff("c", "W", "client-user"), signoff("t", "H", "staff", null)]);
    expect(c["Client representative"]).toMatchObject({ name: "Suresh", recorded: "Signed off electronically in QMP Inspect", date: "2026-12-26T10:00:00Z" });
    expect(c["TPI / Lab"]).toMatchObject({ name: "Hari (JAGS)", recorded: "Signed by JAGS on behalf of this party", tone: "warn" });
    expect(c["Main contractor"]).toMatchObject({ recorded: "Not required for this activity", tone: "muted" });
    expect(card([])["TPI / Lab"]).toMatchObject({ recorded: "Awaiting sign-off (Hold)", tone: "warn" });
    expect(card([])["TPI / Lab"].name).toBeUndefined();
  });

  it("does not count a notified or withdrawn sign-off as signed, and says when nobody responded", () => {
    expect(card([{ ...signoff("t", "H", "staff"), status: "notified" }])["TPI / Lab"].recorded).toBe("Awaiting sign-off (Hold)");
    expect(card([{ ...signoff("c", "W", "client-user"), status: "proceeded_no_response", signed_off_at: null }])["Client representative"].recorded).toBe("No response after notice; work proceeded");
  });

  it("leaves the space blank when there is no ITP activity to say who must sign", () => {
    expect(card([], null)["Client representative"].recorded).toBeUndefined();
  });

  it("says when a named person drew no signature", () => {
    expect(drawnSignatureCard("Witness", null, "Ann", null, "2026-12-27")).toMatchObject({ name: "Ann", recorded: "No signature captured" });
  });

  const ncr: NcrSignatureInput = {
    raisedBy: { name: "Anil", isStaff: true, organisation: "JAGS Assurance" }, raisedAt: "2026-12-27", responsibleParty: "Builder", assignedTo: { name: "Ravi", isStaff: false, organisation: "Builder" }, hasCorrectiveAction: true,
    closedBy: { name: "Hari", isStaff: true, organisation: "JAGS Assurance" }, closedAt: "2026-12-28", clientName: "Acme", clientAcceptanceRequired: false, clientDecision: null, clientDecidedBy: null, clientDecidedAt: null,
  };
  it("shows only the people who act on an NCR", () => {
    expect(ncrSignatureCards(ncr).map((c) => [c.role, c.name])).toEqual([["Raised by", "Anil"], ["Corrective action by", "Ravi"], ["Verified and closed by", "Hari"]]);
    const open = ncrSignatureCards({ ...ncr, closedBy: null, closedAt: null, hasCorrectiveAction: false, clientAcceptanceRequired: true });
    expect(open.map((c) => c.recorded)).toEqual(["Raised electronically in QMP Inspect", "Corrective action awaited", "Awaiting verification", "Awaiting client acceptance"]);
    expect(ncrSignatureCards({ ...ncr, clientDecision: "rejected", clientDecidedAt: "2026-12-28", clientDecidedBy: { name: "Suresh", isStaff: false, organisation: "Acme" } })[3]).toMatchObject({ recorded: "Rejected electronically in QMP Inspect", tone: "warn" });
  });
});
