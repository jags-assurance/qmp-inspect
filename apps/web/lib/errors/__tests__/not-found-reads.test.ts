import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const pages = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? pages(join(dir, e.name)) : e.name.endsWith(".tsx") ? [join(dir, e.name)] : []
  );

// `const { data: x } = await supabase...` followed by `if (!x) notFound()` tells the user a valid record does
// not exist whenever the database is slow. Read it through loaded() or check the error.
it("no page says 'not found' for a read whose failure it ignored", () => {
  const bad: string[] = [];
  for (const file of pages(join(__dirname, "../../../app"))) {
    const src = readFileSync(file, "utf8");
    for (const [, name] of src.matchAll(/if \(!(\w+)\)\s*(?:\{[\s\S]{0,400}?)?notFound\(\)/g)) {
      if (new RegExp(`const \\{ data: ${name} \\} = await (?!loaded\\()`).test(src)) bad.push(`${file}: ${name}`);
    }
  }
  expect(bad).toEqual([]);
});

it("the dashboard never shows a failed count as 0", () => {
  const src = readFileSync(join(__dirname, "../../../app/inspect/page.tsx"), "utf8");
  const heads = [...src.matchAll(/(loaded\()?supabase\s*\.from\([^)]*\)\s*\.select\([^)]*head: true/g)];
  expect(heads.length).toBeGreaterThan(5);
  expect(heads.filter((m) => !m[1]).map((m) => m[0])).toEqual([]);
});
