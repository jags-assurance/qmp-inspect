import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checklistGuideStep,
  databookGuideStep,
  getGuideProcess,
  guideRole,
  guideView,
  inspectionGuideStep,
  itpGuideSkip,
  itpGuideStep,
  ncrGuideStep,
  punchGuideStep,
} from "../processes";
import { parseTarget } from "../clicks";

const KEYS = ["itp", "inspection", "ncr", "punch", "databook", "vault", "newncr", "newproject", "newitp"];
const ROOT = path.resolve(__dirname, "../../..");

function sources(dir: string): string {
  return fs
    .readdirSync(path.join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => fs.readFileSync(path.join(ROOT, dir, f), "utf8"))
    .join("\n");
}

describe("guide steps", () => {
  const actions = KEYS.flatMap((k) => getGuideProcess(k)!.steps.flatMap((step) => step.actions));

  it("point only at boxes and buttons that exist on a screen", () => {
    const code = sources("app") + sources("components");
    const missing = actions
      .map((a) => parseTarget(a.target))
      .flatMap((t) => [t.within, t.id, t.field && `name="${t.field}"`])
      .filter((t) => t && !code.includes(t));
    expect(missing).toEqual([]);
  });

  it("say what goes in every box; only a button may use its own words", () => {
    expect(actions.filter((a) => a.do !== "press" && !a.label)).toEqual([]);
  });

  it("give every step an owner, an instruction and a button", () => {
    for (const k of KEYS)
      for (const s of getGuideProcess(k)!.steps) {
        expect(s.roles.length, s.id).toBeGreaterThan(0);
        expect(s.who && s.say && s.actions.length, s.id).toBeTruthy();
      }
  });

  it("tell each role whether it is their turn", () => {
    expect(guideView("itp", "accept", "client")?.current?.yours).toBe(true);
    expect(guideView("itp", "accept", "engineer")?.current?.yours).toBe(false);
    expect(guideView("inspection", "answer", "tpi")?.current?.yours).toBe(false);
    expect(guideView("inspection", "answer", "contractor")?.current?.yours).toBe(true);
    expect(guideView("nope", "x", "admin")).toBeNull();
    expect(guideView("itp", "nope", "admin")).toBeNull();
    expect(guideView("ncr", "done", "admin")?.current).toBeNull();
  });

  it("recognise the five roles", () => {
    const g = (role: string) => ({ isJagsStaff: false, grants: [{ role }] });
    expect(guideRole({ isJagsStaff: true, grants: [] }, true)).toBe("admin");
    expect(guideRole({ isJagsStaff: true, grants: [] }, false)).toBe("engineer");
    expect(guideRole(g("client"), false)).toBe("client");
    expect(guideRole(g("subcontractor"), false)).toBe("contractor");
    expect(guideRole(g("main_contractor"), false)).toBe("contractor");
    expect(guideRole(g("tpi_lab"), false)).toBe("tpi");
  });
});

describe("where a record is now", () => {
  it("ITP", () => {
    const base = { canAccept: false, toNotify: false, signoffsOpen: false };
    expect(itpGuideStep({ ...base, status: "draft" })).toBe("write");
    expect(itpGuideStep({ ...base, status: "under_review" })).toBe("approve");
    expect(itpGuideStep({ ...base, status: "approved", canAccept: true, toNotify: true })).toBe("accept");
    expect(itpGuideStep({ ...base, status: "approved", toNotify: true })).toBe("notify");
    expect(itpGuideStep({ ...base, status: "client_accepted", signoffsOpen: true })).toBe("sign");
    expect(itpGuideStep({ ...base, status: "client_accepted" })).toBe("done");
    expect(itpGuideStep({ ...base, status: "withdrawn" })).toBeNull();
    expect(itpGuideSkip("approved", "notify")).toEqual(["accept"]);
    expect(itpGuideSkip("client_accepted", "notify")).toEqual([]);
  });

  it("inspection", () => {
    const base = { needsConfirm: false, draft: true, allAnswered: false, hasEvidence: false };
    expect(checklistGuideStep({ ...base, needsConfirm: true })).toBe("confirm");
    expect(checklistGuideStep({ ...base, draft: false })).toBe("start");
    expect(checklistGuideStep({ ...base, allAnswered: true })).toBe("answer");
    expect(checklistGuideStep({ ...base, allAnswered: true, hasEvidence: true })).toBe("sign");
    expect(inspectionGuideStep({ result: "fail", released: false })).toBe("fix");
    expect(inspectionGuideStep({ result: "pass", released: false })).toBe("irn");
    expect(inspectionGuideStep({ result: "pass", released: true })).toBe("done");
  });

  it("NCR, punch item and Data Book", () => {
    const n = { status: "in_progress", assigned: true, actionSaved: true, evidence: 0 };
    expect(ncrGuideStep({ ...n, status: "open" })).toBe("assign");
    expect(ncrGuideStep({ ...n, actionSaved: false })).toBe("action");
    expect(ncrGuideStep(n)).toBe("evidence");
    expect(ncrGuideStep({ ...n, evidence: 1 })).toBe("send");
    expect(ncrGuideStep({ ...n, status: "pending_verification" })).toBe("verify");
    expect(punchGuideStep({ open: 2, resolved: 1 }, "admin")).toBe("verify");
    expect(punchGuideStep({ open: 2, resolved: 1 }, "contractor")).toBe("resolve");
    expect(punchGuideStep({ open: 0, resolved: 0 }, "client")).toBe("done");
    expect(databookGuideStep({ status: null, gatesPass: false, acknowledged: false })).toBe("create");
    expect(databookGuideStep({ status: "draft", gatesPass: false, acknowledged: false })).toBe("clear");
    expect(databookGuideStep({ status: "draft", gatesPass: true, acknowledged: false })).toBe("compile");
    expect(databookGuideStep({ status: "compiled", gatesPass: true, acknowledged: false })).toBe("issue");
    expect(databookGuideStep({ status: "issued", gatesPass: true, acknowledged: true })).toBe("done");
  });
});
