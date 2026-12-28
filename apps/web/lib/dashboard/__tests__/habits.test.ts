import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadHabits, usualNext } from "../habits";

const a = (entity_type: string, action: string) => ({ entity_type, action });
/** Written oldest first for reading; the function takes newest first. */
const newestFirst = (...rows: ReturnType<typeof a>[]) => rows.reverse();

describe("the usual next step", () => {
  const pair = [a("inspection_record", "completed"), a("ncr", "created")];
  it("is what followed the same action at least three times", () => {
    expect(usualNext(newestFirst(...pair, ...pair, ...pair, pair[0]))?.href).toBe("/inspect/ncrs");
    expect(usualNext(newestFirst(...pair, ...pair, pair[0]))).toBeNull();
  });
  it("ignores sign-ins and settings in between", () => {
    const noise = a("auth", "sign_in");
    expect(usualNext(newestFirst(...pair, noise, pair[0], noise, pair[1], ...pair, pair[0], noise))?.href).toBe("/inspect/ncrs");
  });
  it("says nothing for a new person or for more of the same", () => {
    expect(usualNext([])).toBeNull();
    expect(usualNext(Array(9).fill(a("itp", "updated")))).toBeNull();
  });
});

describe("reading the habit table", () => {
  const client = (result: unknown) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "order"]) q[m] = () => q;
    q.limit = async () => result;
    return { from: () => q } as unknown as SupabaseClient;
  };
  it("returns null when it is not in the database yet, without logging an error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await loadHabits(client({ data: null, error: { code: "PGRST205", message: "schema cache" } }), "u")).toBeNull();
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
  it("returns the rows", async () => {
    expect(await loadHabits(client({ data: [a("itp", "x")], error: null }), "u")).toEqual([a("itp", "x")]);
  });
});
