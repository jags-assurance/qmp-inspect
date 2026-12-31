import { describe, expect, it } from "vitest";
import { buildTodos, lastWorkedOn, mayApprove, mayReview, rankByHabit, type WaitingRows } from "../suggestions";

const row = (id: string, project_id = "p1") => ({ id, project_id });
const none: WaitingRows = { toReview: [], toRelease: [], itps: [], ncrs: [], punch: [], rejectedHandovers: [], booksToIssue: [] };
const act = (entity_type: string, action: string, entity_id: string | null = "x") => ({ entity_type, entity_id, project_id: "p1", action, summary: `${entity_type} ${action}` });

describe("what to do next", () => {
  it("counts in plain words and opens the exact record", () => {
    const todos = buildTodos({ ...none, toReview: [row("i1"), row("i2")], punch: [row("u1")] }, true);
    expect(todos.map((t) => t.text)).toEqual(["1 punch item needs verification", "2 inspections are waiting for review"]);
    expect(todos[0].href).toBe("/inspect/projects/p1/punch-list?item=u1");
    expect(todos[1].href).toBe("/inspect/inspections/i1");
  });

  it("opens the list across all projects when the records are in several", () => {
    expect(buildTodos({ ...none, itps: [row("a"), row("b", "p2")] }, true)[0].href).toBe("/inspect/itps?project=&status=under_review");
    expect(buildTodos({ ...none, itps: [row("a"), row("b")] }, true)[0].href).toBe("/inspect/itps?project=p1&status=under_review");
  });

  it("leaves verification to admins and says nothing when nothing waits", () => {
    expect(buildTodos({ ...none, ncrs: [row("n")], punch: [row("u")] }, false)).toEqual([]);
    expect(buildTodos(none, true)).toEqual([]);
  });

  it("puts the work a person does most first, after three times", () => {
    const todos = buildTodos({ ...none, ncrs: [row("n")], itps: [row("t")] }, true);
    expect(rankByHabit(todos, ["itp", "itp"])).toMatchObject({ usual: null, todos: [{ id: "ncr-verify" }, { id: "itp-review" }] });
    expect(rankByHabit(todos, ["itp", "itp", "itp"])).toMatchObject({ usual: "itp-review", todos: [{ id: "itp-review" }, { id: "ncr-verify" }] });
  });

  it("offers the last record worked on, unless that finished it", () => {
    expect(lastWorkedOn([act("auth", "sign_in"), act("ncr", "updated", "n1")])?.href).toBe("/inspect/ncrs/n1");
    expect(lastWorkedOn([act("ncr", "closed", "n1"), act("itp", "updated", "t1")])).toBeNull();
    expect(lastWorkedOn([])).toBeNull();
  });
});

describe("own work is not offered for review", () => {
  it("skips an inspection the person carried out", () => {
    expect(mayReview({ inspector_id: "me" }, "me")).toBe(false);
    expect(mayReview({ inspector_id: "other" }, "me")).toBe(true);
  });
  it("skips an ITP the person prepared or submitted, except for an Admin", () => {
    expect(mayApprove({ prepared_by: "me", reviewed_by: null }, "me", false)).toBe(false);
    expect(mayApprove({ prepared_by: "other", reviewed_by: "me" }, "me", false)).toBe(false);
    expect(mayApprove({ prepared_by: "other", reviewed_by: "other" }, "me", false)).toBe(true);
    expect(mayApprove({ prepared_by: "me", reviewed_by: "me" }, "me", true)).toBe(true);
  });
});
