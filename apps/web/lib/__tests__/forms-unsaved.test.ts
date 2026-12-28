import { describe, expect, it } from "vitest";
import { leavesPage } from "../forms-unsaved";

const at = (p: string) => new URL(p, "https://app.test");

describe("leavesPage", () => {
  it("asks when the form goes off the screen", () => {
    expect(leavesPage(at("/inspect/ncrs/1"), at("/inspect"))).toBe(true);
    expect(leavesPage(at("/inspect/projects/1?tab=a"), at("/inspect/projects/1?tab=b"))).toBe(true);
    expect(leavesPage(at("/inspect"), new URL("https://other.test/inspect"))).toBe(true);
  });
  it("stays quiet for links inside the same screen", () => {
    expect(leavesPage(at("/inspect/ncrs/1"), at("/inspect/ncrs/1#comments"))).toBe(false);
    expect(leavesPage(at("/inspect/ncrs?page=1"), at("/inspect/ncrs?page=2"))).toBe(false);
  });
});
