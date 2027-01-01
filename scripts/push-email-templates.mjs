// Copies the login email templates in supabase/templates into a hosted Supabase project, so nobody pastes them by hand.
//
//   SUPABASE_ACCESS_TOKEN=... node scripts/push-email-templates.mjs <project-ref>            shows what is different
//   SUPABASE_ACCESS_TOKEN=... node scripts/push-email-templates.mjs <project-ref> --apply    changes it
//
// The list of templates and their subjects is [auth.email.template.*] in supabase/config.toml. Only those subjects and
// bodies are sent: no other Auth setting is read out, printed or changed. --apply first saves the old templates to a file.
// Token: https://supabase.com/dashboard/account/tokens (it can change your whole account, so delete it afterwards).
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const ref = args.find((a) => !a.startsWith("--"));
const token = process.env.SUPABASE_ACCESS_TOKEN?.trim();
const api = process.env.SUPABASE_API_URL ?? "https://api.supabase.com";

// Thrown, not process.exit(): exiting right after a request crashes Node on Windows.
function stop(message) {
  throw new Error(message);
}

/** { mailer_subjects_invite: "...", mailer_templates_invite_content: "<html>", ... } */
function wantedFields() {
  const config = readFileSync(join(root, "supabase/config.toml"), "utf8").replace(/\r\n/g, "\n");
  const fields = {};
  for (const [, name, body] of config.matchAll(/^\[auth\.email\.template\.(\w+)\]\n((?:(?!\[).*\n?)*)/gm)) {
    const subject = /^subject\s*=\s*"(.*)"\s*$/m.exec(body)?.[1];
    const path = /^content_path\s*=\s*"(.*)"\s*$/m.exec(body)?.[1];
    if (!subject || !path) stop(`supabase/config.toml: template "${name}" needs a subject and a content_path.`);
    const html = readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");
    if (!html.includes("{{ .ConfirmationURL }}") && !html.includes("{{ .Token }}")) stop(`${path} has no {{ .ConfirmationURL }} or {{ .Token }}, so nobody could use it.`);
    fields[`mailer_subjects_${name}`] = subject;
    fields[`mailer_templates_${name}_content`] = html;
  }
  return fields;
}

async function call(method, body) {
  const res = await fetch(`${api}/v1/projects/${ref}/config/auth`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }).catch((err) => stop(`Could not reach Supabase: ${err.message}`));
  if (res.ok) return res.json();
  const text = (await res.text()).slice(0, 300);
  if (res.status === 401) stop("Supabase refused the token. Make a new one and try again.");
  if (/entitlement_required/.test(text)) {
    stop("Supabase does not allow this project to change its templates while it uses the built-in email sender on the Free plan. Set up custom SMTP first, then run this again.");
  }
  stop(`Supabase answered ${res.status}: ${text}`);
}

async function main() {
  if (!ref || !/^[a-z0-9]{10,40}$/.test(ref)) stop("Give the project ref: node scripts/push-email-templates.mjs <project-ref> [--apply]");
  if (!token) stop("Set SUPABASE_ACCESS_TOKEN first.");

  const wanted = wantedFields();
  const names = Object.keys(wanted);
  if (names.length === 0) stop("No [auth.email.template.*] sections found in supabase/config.toml.");
  const same = (a, b) => (a ?? "").replace(/\r\n/g, "\n").trim() === b.trim();
  const differences = (live) => names.filter((n) => !same(live[n], wanted[n]));

  const live = await call("GET");
  const changed = differences(live);
  for (const n of names) console.log(`${changed.includes(n) ? "different" : "same     "}  ${n}`);
  if (changed.length === 0) {
    console.log("\nAll templates are already up to date.");
  } else if (!apply) {
    console.log(`\n${changed.length} to change. Nothing was changed. Add --apply to update them.`);
  } else {
    const backup = join(tmpdir(), `supabase-email-templates-${ref}-${Date.now()}.json`);
    writeFileSync(backup, JSON.stringify(Object.fromEntries(names.map((n) => [n, live[n] ?? null])), null, 2));
    console.log(`\nOld templates saved to ${backup}`);
    await call("PATCH", Object.fromEntries(changed.map((n) => [n, wanted[n]])));
    const left = differences(await call("GET"));
    if (left.length > 0) stop(`Supabase did not keep: ${left.join(", ")}`);
    console.log("Done. All templates are now live. Send yourself a password reset to see one.");
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
