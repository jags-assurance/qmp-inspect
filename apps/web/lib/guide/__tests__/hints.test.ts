import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PAGE_HINTS } from "../hints";

const ROOT = path.resolve(__dirname, "../../..");
const code = ["app", "components"]
  .flatMap((dir) =>
    fs
      .readdirSync(path.join(ROOT, dir), { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".tsx"))
      .map((f) => fs.readFileSync(path.join(ROOT, dir, f), "utf8"))
  )
  .join("\n")
  .replaceAll("&amp;", "&");

describe("page hints", () => {
  it("name only buttons and fields that are on a screen", () => {
    const names = Object.values(PAGE_HINTS).flatMap((h) => h.steps.flatMap((s) => [...s.matchAll(/"([^"]+)"/g)].map((m) => m[1])));
    expect(names.length).toBeGreaterThan(10);
    expect(names.filter((n) => !code.includes(n))).toEqual([]);
  });
  it("are 2 to 4 steps and are each used on a page", () => {
    for (const [key, h] of Object.entries(PAGE_HINTS)) {
      expect(h.steps.length, key).toBeGreaterThanOrEqual(2);
      expect(h.steps.length, key).toBeLessThanOrEqual(4);
      expect(code.includes(`<PageHint page="${key}"`), key).toBe(true);
    }
  });
});
