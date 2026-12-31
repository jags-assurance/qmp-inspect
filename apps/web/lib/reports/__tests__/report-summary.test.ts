import { beforeEach, describe, expect, it } from "vitest";
import { resetTestCtx, sessions } from "@/lib/test-utils/mock-supabase";
import { aggregateReportSummaryData } from "../report-summary";

const START = "2026-11-01T00:00:00Z";
const END = "2026-12-01T00:00:00Z";
const rows = (n: number, make: (i: number) => unknown) => Array.from({ length: n }, (_, i) => make(i));
/** Answers a paged read the way the database does: never more than 1000 rows. */
const paged = (all: unknown[]) => (c: { filters: unknown[][] }) => {
  const range = c.filters.find((f) => f[0] === "range") as [string, number, number] | undefined;
  return { data: range ? all.slice(range[1], range[2] + 1) : all.slice(0, 1000) };
};

describe("aggregateReportSummaryData", () => {
  let mock: ReturnType<typeof resetTestCtx>;
  beforeEach(() => {
    mock = resetTestCtx(sessions.admin());
    mock.on("organizations", "select", { data: { name: "Acme" } });
    mock.on("projects", "select", { data: [{ id: "p1" }] });
    mock.on("itps", "select", { data: [{ id: "i1", status: "client_accepted" }] });
    mock.on("ncrs", "select", (c) => paged(c.filters.some((f) => f[0] === "gte" && f[1] === "created_at") ? rows(1500, (i) => ({ id: `n${i}` })) : [])(c));
    mock.on("inspection_records", "select", { data: [] });
  });

  it("counts past 1000 rows", async () => {
    mock.on("inspection_records", "select", (c) =>
      c.filters.some((f) => f[0] === "gte") ? paged(rows(2300, (i) => ({ itp_item_id: `x${i}`, overall_result: "pass", created_at: START })))(c) : { data: [] }
    );
    const r = await aggregateReportSummaryData(mock.client as never, "org-1", START, END);
    expect(r).toMatchObject({ inspectionsCompleted: 2300, ncrsOpened: 1500, ncrsClosed: 0, firstTimePassRate: 100, itpCompletionRate: 100 });
  });

  it("a re-inspection of something first inspected earlier is not a first attempt", async () => {
    mock.on("inspection_records", "select", (c) =>
      c.filters.some((f) => f[0] === "gte")
        ? { data: [{ itp_item_id: "old", overall_result: "pass", created_at: START }, { itp_item_id: "new", overall_result: "fail", created_at: START }] }
        : { data: [{ itp_item_id: "old" }] }
    );
    const r = await aggregateReportSummaryData(mock.client as never, "org-1", START, END);
    expect(r.firstTimePassRate).toBe(0);
    expect(r.inspectionsCompleted).toBe(2);
  });

  it("throws instead of showing half the numbers", async () => {
    mock.on("itps", "select", { error: { message: "boom" } });
    await expect(aggregateReportSummaryData(mock.client as never, "org-1", START, END)).rejects.toThrow(/boom/);
  });
});
