import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ownWords, parseTarget } from "../clicks";
import { GUIDE_JOBS, GUIDE_ROLES, JOB_PHASES, jobPlace, jobsFor, openingJob } from "../jobs";
import { addressPattern, PAGE_GUIDES, pageGuideFor } from "../pages";
import { buildJourney, type JourneyFacts } from "@/lib/journey/steps";

const ROOT = path.resolve(__dirname, "../../..");
const APP = path.join(ROOT, "app/inspect");
const files = (dir: string) => fs.readdirSync(path.join(ROOT, dir), { recursive: true, encoding: "utf8" }).map((f) => f.replaceAll("\\", "/"));
const code = ["app", "components"]
  .flatMap((dir) => files(dir).filter((f) => f.endsWith(".tsx") && !f.endsWith("how-to-view.tsx")).map((f) => fs.readFileSync(path.join(ROOT, dir, f), "utf8")))
  .join("\n")
  .replaceAll("&amp;", "&");

const ID = "11111111-0000-4000-8000-000000000001";
/** Every address in the app, with a record's id where one goes. */
const addresses = fs
  .readdirSync(APP, { recursive: true, encoding: "utf8" })
  .map((f) => f.replaceAll("\\", "/"))
  .filter((f) => f === "page.tsx" || f.endsWith("/page.tsx"))
  .map((f) => ({ file: f, url: ("/inspect/" + f.replace(/\/?page\.tsx$/, "")).replace(/\[[^\]]+\]/g, ID).replace(/\/$/, "") }));

describe("a guide on every page", () => {
  it("covers every page, by its own guide or by a process", () => {
    expect(addresses.length).toBeGreaterThan(50);
    // Pages that only add information and explain themselves.
    const plain = ["/inspect/guide", "/inspect/whats-new"];
    // The page or the view it renders marks its place in a process.
    const marked = (file: string) => {
      const dir = path.dirname(path.join(APP, file));
      return fs.readdirSync(dir).some((f) => f.endsWith(".tsx") && fs.readFileSync(path.join(dir, f), "utf8").includes("<GuideMarker"));
    };
    // Two addresses that show the ITP page itself.
    const same = [`/inspect/itps/${ID}/approval-roadmap`, `/inspect/itps/${ID}/status`];
    const missing = addresses.filter((a) => !plain.includes(a.url) && !same.includes(a.url) && !marked(a.file) && !pageGuideFor(a.url, null));
    expect(missing).toEqual([]);
  });

  it("covers every section of Settings", () => {
    const src = fs.readFileSync(path.join(APP, "settings/page.tsx"), "utf8");
    const keys = [...src.slice(src.indexOf("const RENDERERS"), src.indexOf("const ALL_AREAS")).matchAll(/^ {2}"?([a-z-]+)"?: \(/gm)].map((m) => m[1]).filter((k) => k !== "cloud-sync");
    expect(keys.length).toBeGreaterThan(20);
    expect(keys.filter((k) => pageGuideFor("/inspect/settings", k)?.section !== k)).toEqual([]);
    expect(pageGuideFor("/inspect/organisation/teams", null)?.section).toBe("teams");
    expect(pageGuideFor("/inspect/settings", null)?.id).toBe("settings");
  });

  it("points only at buttons, fields and pages that exist", () => {
    const problems: string[] = [];
    for (const g of [...PAGE_GUIDES, ...GUIDE_JOBS.flatMap((j) => j.steps.map((s) => ({ id: `${j.key}/${s.id}`, actions: s.actions })))]) {
      for (const a of g.actions) {
        const t = parseTarget(a.target);
        if (t.text && !code.includes(t.text)) problems.push(`${g.id}: no button "${t.text}"`);
        if (t.field && !new RegExp(`name=\\{?["'\`]${t.field}["'\`]`).test(code)) problems.push(`${g.id}: no field ${t.field}`);
        if (t.id && !code.includes(`"${t.id}"`)) problems.push(`${g.id}: no hook ${t.id}`);
        if (t.link?.startsWith("/inspect")) {
          const url = t.link.split("?")[0].replace(/\*$/, "").replaceAll("#", ID).replace(/\/$/, "");
          if (!addresses.some((x) => x.url === url)) problems.push(`${g.id}: no page ${t.link}`);
        }
        if (a.do !== "press" && !a.label) problems.push(`${g.id}: ${a.target} needs a label`);
      }
    }
    expect(problems).toEqual([]);
    expect(new Set(PAGE_GUIDES.map((g) => g.id)).size).toBe(PAGE_GUIDES.length);
  });

  it("matches one record, not a word", () => {
    expect(addressPattern("/ncrs/#").test(`/ncrs/${ID}`)).toBe(true);
    expect(addressPattern("/ncrs/#").test("/ncrs/new")).toBe(false);
    expect(addressPattern("?itp=#*").test(`?itp=${ID}&page=2`)).toBe(true);
    expect(pageGuideFor("/inspect", null)?.id).toBe("dashboard");
  });

  it("explains the open tab of a project, not the project", () => {
    expect(pageGuideFor(`/inspect/projects/${ID}`, null, "registers")?.id).toBe("registers");
    expect(pageGuideFor(`/inspect/projects/${ID}`, null, "itps")?.id).toBe("itps");
    expect(pageGuideFor(`/inspect/projects/${ID}`, null, "overview")?.id).toBe("project");
  });
});

const EMPTY: JourneyFacts = {
  organisationId: null, projectId: null, hasNumbering: false, teamCount: 0, projectCount: 0, partyCount: 0, vaultDocCount: 0, registerCount: 0,
  itpTotal: 0, itpActivityCount: 0, itpApproved: 0, firstApprovedItpId: null, inspectionCount: 0, inspectionsPassed: 0, checklistTotal: 0,
  partiesWithoutLogin: 0, signoffTotal: 0, signoffOutstanding: 0, openNcrCount: 0, openPunchCount: 0, irnCount: 0, dataBookStatus: "none",
  handoverIssued: false, handoverAcknowledged: false, projectCompleted: false, pendingSignoffs: 0, firstSignoffHref: null, itpDraft: 0,
  itpAwaitingClient: 0, inspectionsInProgress: 0, canCreateItp: false,
};

describe("the guide section", () => {
  it("names every button it shows, with words that are on the button", () => {
    for (const job of GUIDE_JOBS) {
      for (const step of job.steps) {
        for (const a of step.actions.filter((x) => !x.label)) {
          expect(ownWords(a.target), a.target).not.toBe("");
          expect(code.includes(ownWords(a.target)), ownWords(a.target)).toBe(true);
        }
      }
    }
  });
  it("shows every process once, in the order of the Workflow page, with something to do for every role", () => {
    expect(new Set(GUIDE_JOBS.map((j) => j.key)).size).toBe(GUIDE_JOBS.length);
    for (const j of GUIDE_JOBS) expect(j.steps.length > 0 && j.done !== "", j.key).toBe(true);
    // One phase after the other, never back.
    const phases = GUIDE_JOBS.map((j) => JOB_PHASES.indexOf(j.phase));
    expect(phases).toEqual([...phases].sort((a, b) => a - b));
    for (const r of GUIDE_ROLES) expect(jobsFor(r.key).length, r.key).toBeGreaterThan(5);
    const order = buildJourney(EMPTY).map((s) => s.key);
    const starts = GUIDE_JOBS.map((j) => order.findIndex((k) => j.journey.includes(k))).filter((n) => n >= 0);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    // Every step of the Workflow page, for every role, belongs to a process here.
    const all = GUIDE_ROLES.flatMap((r) => buildJourney(EMPTY, r.key).map((s) => s.key));
    expect(all.filter((k) => k !== "project-open" && !GUIDE_JOBS.some((j) => j.journey.includes(k)))).toEqual([]);
  });

  it("tells each page which process it belongs to", () => {
    expect(jobPlace("admin", { page: "settings-clients" })).toMatchObject({ n: 1, job: { key: "client" }, next: { key: "identity" } });
    expect(jobPlace("engineer", { process: "itp", step: "approve" })?.job.key).toBe("itp");
    expect(jobPlace("contractor", { process: "inspection", step: "fix" })?.job.key).toBe("reinspect");
    expect(jobPlace("engineer", { process: "inspection", step: "done" })?.job.key).toBe("release");
    expect(jobPlace("client", { process: "databook", step: "acknowledge" })?.job.key).toBe("handover");
    expect(jobPlace("client", { page: "settings-usage" })).toBeNull();
  });

  it("marks what is done and opens the next process", () => {
    const start = jobsFor("admin", buildJourney(EMPTY));
    expect(openingJob(start, undefined).key).toBe("client");
    const later = jobsFor("admin", buildJourney({ ...EMPTY, organisationId: "o", projectId: "p", projectCount: 1, partyCount: 3, vaultDocCount: 2 }));
    expect(later.find((j) => j.key === "companies")?.state).toBe("done");
    expect(later.find((j) => j.key === "newncr")?.state).toBeNull();
    expect(openingJob(later, undefined).key).toBe("newitp");
    expect(openingJob(later, "vault").key).toBe("vault");
    expect(openingJob(jobsFor("client"), "nonsense").key).not.toBe("client");
    expect(later.filter((j) => j.state === "next")).toHaveLength(1);
  });
});
