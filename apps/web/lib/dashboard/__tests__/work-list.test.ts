import { describe, expect, it } from "vitest";
import { buildWorkList, type WorkChecklist, type WorkInput } from "../work-list";

const none: WorkInput = { signoffs: { items: [], total: 0, notify: null }, todos: [], holds: { count: 0, oldestDays: 0 }, today: "2026-12-31" };
const check = (templateId: string, over: Partial<WorkChecklist> = {}): WorkChecklist => ({ templateId, checklistNumber: templateId, activity: "Weld check", projectName: "P", status: "not_started", overdue: false, mine: false, ...over });
const signoff = { id: "s1", kind: "sign_off" as const, activity: "Lift", itpNumber: "ITP-1", projectName: "P", href: "/inspect/itps/1", stages: [], position: null };

describe("buildWorkList", () => {
  it("is empty when nothing waits", () => {
    expect(buildWorkList(none)).toEqual([]);
  });

  it("puts what blocks others first, then started work, then new inspections, then reviews", () => {
    const ids = buildWorkList({
      ...none,
      signoffs: { items: [signoff], total: 1, notify: { count: 2, approximate: false, href: "/inspect/itps", itpCount: 2 } },
      holds: { count: 1, oldestDays: 4 },
      checklists: [check("new"), check("started", { status: "in_progress" })],
      ncrs: [{ id: "n", ncrNumber: "N-1", description: "d", dueDate: null, projectName: "P" }],
      todos: [{ id: "irn-issue", entity: "irn", count: 1, href: "/x", text: "t", action: "Issue it" }],
    }).map((i) => i.id);
    expect(ids).toEqual(["sign-s1", "holds", "check-started", "ncr-n", "check-new", "irn-issue", "notify"]);
  });

  it("lists own checklists first and folds the rest into one line at the end", () => {
    const items = buildWorkList({ ...none, checklists: [check("a"), check("b"), check("late", { overdue: true }), check("mine", { mine: true }), check("c")] });
    expect(items.map((i) => i.id)).toEqual(["check-mine", "check-late", "check-a", "start-more"]);
    expect(items[1].badge).toBe("overdue");
    expect(items[3]).toMatchObject({ title: "2 more inspections to start", href: "/inspect/start-work" });
  });

  it("keeps a failed inspection in the list, and puts work waiting for a Hold last", () => {
    const items = buildWorkList({ ...none, checklists: [check("held", { mine: true, overdue: true, held: true }), check("new"), check("failed", { status: "failed" })] });
    expect(items.map((i) => i.id)).toEqual(["check-failed", "check-new", "check-held"]);
    expect(items[0]).toMatchObject({ title: "Failed, inspect again: Weld check", action: "Inspect again" });
    expect(items[2]).toMatchObject({ badge: "waiting for a Hold", action: "Open" });
  });

  it("marks an NCR overdue only after its due date", () => {
    const ncr = (id: string, dueDate: string) => ({ id, ncrNumber: id, description: "d", dueDate, projectName: "P" });
    expect(buildWorkList({ ...none, ncrs: [ncr("a", "2026-12-30"), ncr("b", "2026-12-31")] }).map((i) => i.badge)).toEqual(["overdue", "due 2026-12-31"]);
  });

  it("says how many sign-offs are not shown", () => {
    expect(buildWorkList({ ...none, signoffs: { items: [signoff], total: 7, notify: null } })[1].title).toBe("6 more to sign off");
  });

  it("offers automatic notices only while somebody still has to press Notify", () => {
    const notify = { count: 2, approximate: false, href: "/inspect/itps", itpCount: 2 };
    const href = "/inspect/settings?section=numbering&org=o1";
    expect(buildWorkList({ ...none, autoNoticeHref: href })).toEqual([]);
    expect(buildWorkList({ ...none, autoNoticeHref: href, signoffs: { items: [], total: 0, notify } }).map((i) => i.id)).toEqual(["notify", "auto-notice"]);
    expect(buildWorkList({ ...none, signoffs: { items: [], total: 0, notify } }).map((i) => i.id)).toEqual(["notify"]);
  });
});
