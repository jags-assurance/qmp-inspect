import { describe, expect, it } from "vitest";
import { clickStates, parseTarget } from "../clicks";

const todo = { done: false, blocked: false };
const done = { done: true, blocked: false };

describe("numbered clicks", () => {
  it("light up the first one that is not done", () => {
    expect(clickStates([done, todo, todo])).toEqual(["done", "now", "later"]);
    expect(clickStates([todo, done, todo])).toEqual(["now", "done", "later"]);
    expect(clickStates([])).toEqual([]);
  });

  it("never say 'press this now' for a button that cannot be pressed", () => {
    expect(clickStates([done, { done: false, blocked: true }])).toEqual(["done", "later"]);
  });

  it("read the target names", () => {
    expect(parseTarget("ncr-next")).toEqual({ within: null, field: null, id: "ncr-next" });
    expect(parseTarget("name:root_cause")).toEqual({ within: null, field: "root_cause", id: null });
    expect(parseTarget("itp-first-item>name:activity")).toEqual({ within: "itp-first-item", field: "activity", id: null });
  });
});
