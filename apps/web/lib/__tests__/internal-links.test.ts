import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");
const files = (dir: string, re: RegExp) => fs.readdirSync(path.join(ROOT, dir), { recursive: true, encoding: "utf8" }).map((f) => f.replaceAll("\\", "/")).filter((f) => re.test(f));

/** Every address the app answers, as segments; a [param] matches anything, a [...rest] matches the remainder. */
const routes = files("app", /(^|\/)(page\.tsx|route\.ts)$/).map((f) => f.split("/").slice(0, -1).filter((s) => !/^\(.*\)$/.test(s)));
const answers = (url: string) => {
  const parts = url.split("/").filter(Boolean);
  return routes.some((r) => {
    const rest = r.findIndex((s) => s.startsWith("[..."));
    if (rest === -1 ? r.length !== parts.length : parts.length < rest) return false;
    return (rest === -1 ? r : r.slice(0, rest)).every((s, i) => s.startsWith("[") || parts[i] === "*" || s === parts[i]);
  });
};

describe("links inside the app", () => {
  it("open a page that exists", () => {
    const dead: string[] = [];
    for (const dir of ["app", "components", "lib"])
      for (const f of files(dir, /\.tsx?$/)) {
        if (f.includes("__tests__")) continue;
        const code = fs.readFileSync(path.join(ROOT, dir, f), "utf8");
        // `const base = "/inspect/projects/..."` is used to build other links in the same file.
        const base = /const base = `(\/inspect\/[^`]*)`/.exec(code)?.[1];
        const text = (base ? code.replaceAll("`${base}", "`" + base) : code)
          // Not links: cache refreshes, and the prefixes that light up a menu entry.
          .replace(/revalidatePath\([^\n]*|activePrefixes: \[[^\]]*\]/g, "");
        for (const m of text.matchAll(/["`](\/inspect(?:\/(?:\$\{[^{}]*\}|[\w-])+)*)(?=["`?#])/g)) {
          const url = m[1].replace(/\$\{[^{}]*\}/g, "*");
          if (!answers(url)) dead.push(`${dir}/${f}: ${url}`);
        }
      }
    expect(dead).toEqual([]);
  });
});
