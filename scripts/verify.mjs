// Every release check in one command: node scripts/verify.mjs  (or: pnpm verify). Run it before each push to main;
// there is no CI, so nothing else does. Add --no-build to skip the production build.
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const web = resolve(root, "apps/web");
const worker = resolve(root, "worker");

/** Only used for the build when this PC has no .env.local; a real value always wins. */
const buildEnv = { NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-check", NEXT_TELEMETRY_DISABLED: "1" };

function run([name, cwd, command, env]) {
  return new Promise((done) => {
    const started = Date.now();
    let output = "";
    const child = spawn(command, { cwd, shell: true, env: { ...env, ...process.env } });
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    child.on("close", (code) => {
      console.log(`${code === 0 ? "PASS" : "FAIL"}  ${name}  (${Math.round((Date.now() - started) / 1000)}s)`);
      if (code !== 0) console.log(output.split("\n").slice(-40).join("\n"));
      done(code === 0);
    });
  });
}

const checks = [
  ["Migration names", root, "node scripts/check-migration-names.mjs"],
  ["Types: web", web, "npx tsc --noEmit"],
  ["Types: worker", worker, "npx tsc --noEmit"],
  ["Lint", web, "npx eslint --quiet"],
  ["Tests: web", web, "npx vitest run"],
  ["Tests: worker", worker, "npm test"],
  ["Known critical security problems", root, "corepack pnpm audit --prod --audit-level critical"],
];
const results = await Promise.all(checks.map(run));
if (!process.argv.includes("--no-build")) results.push(await run(["Production build", web, "npx next build", buildEnv]));
const ok = results.every(Boolean);
console.log(ok ? "\nAll checks passed." : "\nDo not release: fix the failed checks first.");
process.exitCode = ok ? 0 : 1;
