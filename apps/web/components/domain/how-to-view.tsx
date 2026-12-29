import Link from "next/link";
import { cn } from "@/lib/cn";
import { buttonVariants } from "@/components/ui/button";
import { GUIDE_VERB, ownWords } from "@/lib/guide/clicks";
import { GUIDE_ROLES, JOB_PHASES, jobsFor, openingJob, type JobState } from "@/lib/guide/jobs";
import { PAGE_GROUPS, PAGE_GUIDES, pageHref } from "@/lib/guide/pages";
import type { GuideAction, GuideRole } from "@/lib/guide/processes";
import type { SessionContext } from "@/lib/auth/session";
import { loadJourney } from "@/lib/journey/load";
import { ProcessPicker } from "./process-picker";
import { Tx } from "./tx";

/** The same numbered labels as on the real page. */
function Clicks({ actions }: { actions: GuideAction[] }) {
  if (actions.length === 0) return null;
  return (
    <ol className="mt-2 flex flex-wrap gap-2">
      {actions.map((a, i) => (
        <li key={a.target + i} className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-burgundy/40 bg-surface py-1 pe-3 ps-1.5 text-xs font-medium text-ink">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-burgundy font-bold text-white">{i + 1}</span>
          <span><Tx>{GUIDE_VERB[a.do]}</Tx>: <Tx>{a.label ?? ownWords(a.target)}</Tx></span>
        </li>
      ))}
    </ol>
  );
}

const summary = "flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden";
const arrow = <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-90 rtl:rotate-180">›</span>;

const STATE: Record<Exclude<JobState, null>, { word: string; cls: string }> = {
  done: { word: "Done", cls: "bg-success-soft text-success" },
  next: { word: "Do this next", cls: "bg-gold text-ink" },
  todo: { word: "Still to do", cls: "bg-surface-sunken text-ink" },
  optional: { word: "Optional", cls: "bg-surface-sunken text-ink" },
};

const stepLink = "inline-flex min-h-9 max-w-full items-center gap-1 text-sm font-medium text-burgundy hover:underline [@media(pointer:coarse)]:min-h-11";

/**
 * Every process in the app, step by step. The reader chooses one from the list and sees who does each step, what to
 * fill in and press, and which process comes after it. Built from the same lists as the labels on the pages.
 */
export async function HowToView({ session, own, base, params }: { session: SessionContext; own: GuideRole; base: string; params: { as?: unknown; job?: unknown } }) {
  const role = GUIDE_ROLES.find((r) => r.key === params.as)?.key ?? own;
  // Real progress exists only for the reader's own role. The guide still works when it cannot be read.
  const journey = role === own ? await loadJourney(session, {}).catch(() => null) : null;
  const jobs = jobsFor(role, journey && !journey.missed ? journey.steps : []);
  const job = openingJob(jobs, params.job);
  const at = jobs.indexOf(job);
  const chosen = GUIDE_ROLES.find((r) => r.key === role) ?? GUIDE_ROLES[0];
  const after = jobs[at + 1];
  const url = (as: string, key?: string) => `${base}${base.includes("?") ? "&" : "?"}as=${as}${key ? `&job=${key}` : ""}`;
  // A login without the settings never sees those pages.
  const groups = PAGE_GROUPS.filter((g) => g !== "Settings" || role === "admin");
  // Settings pages open for an Admin only.
  const canOpen = (href: string) => own === "admin" || !href.includes("/settings");

  const done = jobs.filter((j) => j.state === "done").length;
  const tracked = jobs.filter((j) => j.state === "done" || j.state === "next" || j.state === "todo").length;
  const marked = !!journey?.project && !journey.missed;
  const before = jobs[at - 1];
  const phases = JOB_PHASES.map((phase) => ({ phase, jobs: jobs.filter((j) => j.phase === phase) })).filter((g) => g.jobs.length > 0);

  return (
    <div className="space-y-8">
      <div>
        <nav aria-label="Role" className="flex flex-wrap items-center gap-2">
          <span className="me-1 text-sm font-medium text-ink"><Tx>Show it for:</Tx></span>
          {GUIDE_ROLES.map((r) => (
            <Link
              key={r.key}
              href={url(r.key, job.key)}
              scroll={false}
              aria-current={r.key === role ? "true" : undefined}
              className={cn(
                "inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm font-medium [@media(pointer:coarse)]:min-h-11",
                r.key === role ? "border-burgundy bg-burgundy text-white" : "border-border bg-surface text-ink hover:border-burgundy/40"
              )}
            >
              <Tx>{r.label}</Tx>
              {r.key === own && <span className={cn("rounded-full px-1.5 py-0.5 text-xs", r.key === role ? "bg-gold text-ink" : "bg-brand-soft text-burgundy")}><Tx>You</Tx></span>}
            </Link>
          ))}
        </nav>
        <p className="mt-2 text-sm text-muted"><Tx>{chosen.part}</Tx></p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label="Process" className="min-w-0 rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-6">
          <ProcessPicker
            value={job.key}
            groups={phases.map((g) => ({ label: g.phase, options: g.jobs.map((j) => ({ key: j.key, n: jobs.indexOf(j) + 1, label: j.name, mark: j.state === "done" ? "✓" : "", href: url(role, j.key) })) }))}
          />
          <div className="mt-5 border-t border-border pt-5">
            <p className="text-xs font-medium text-burgundy"><Tx>{job.phase}</Tx> · {at + 1} <Tx>of</Tx> {jobs.length}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-ink">{at + 1}. <Tx>{job.name}</Tx></h2>
              {job.state && <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", STATE[job.state].cls)}><Tx>{STATE[job.state].word}</Tx></span>}
            </div>
            <p className="mt-1 text-sm text-muted"><Tx>{job.why}</Tx></p>
            <p className="mt-3 rounded-md bg-surface-subtle px-3 py-2 text-sm text-ink"><span className="font-medium"><Tx>Have ready:</Tx></span> <Tx>{job.need}</Tx></p>
            {job.notes.length > 0 && marked && <p className="mt-2 text-sm text-ink"><Tx>Now in</Tx> {journey!.project!.name}: {job.notes.join(" · ")}</p>}
          </div>

          <ol className="mt-5">
            {job.steps.map((s, i) => {
              const mine = s.roles.includes(role);
              const last = i === job.steps.length - 1;
              return (
                <li key={s.id} className="flex gap-3">
                  <div className="flex flex-col items-center" aria-hidden="true">
                    <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold", mine ? "bg-burgundy text-white" : "border border-control-border bg-surface text-muted")}>{i + 1}</span>
                    {!last && <span className="my-1 w-0.5 flex-1 bg-border" />}
                  </div>
                  <div className={cn("min-w-0 flex-1 pt-1", !last && "pb-6")}>
                    <h3 className="text-sm font-semibold text-ink"><span className="sr-only"><Tx>Step</Tx> {i + 1}. </span><Tx>{s.title}</Tx></h3>
                    <p className="mt-0.5 text-xs text-muted">
                      {mine && <span className="me-1.5 rounded-full bg-gold px-2 py-0.5 font-medium text-ink"><Tx>Your step</Tx></span>}
                      <Tx>Done by:</Tx> <Tx>{s.who}</Tx>
                    </p>
                    <p className="mt-1.5 text-sm text-ink"><Tx>{s.say}</Tx></p>
                    <Clicks actions={s.actions.filter((a) => !a.fallback)} />
                    {s.href && canOpen(s.href) && job.steps.length > 1 && (
                      <Link href={s.href} className="mt-1 inline-flex min-h-8 items-center text-sm font-medium text-burgundy hover:underline [@media(pointer:coarse)]:min-h-11"><Tx>Open this page</Tx> →</Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="mt-5 rounded-md bg-success-soft px-3 py-2 text-sm text-success">✓ <Tx>Finished when:</Tx> <Tx>{job.done}</Tx></p>
          {canOpen(job.href) && (
            <Link href={job.href} className={cn(buttonVariants({ variant: "primary" }), "mt-5 h-auto max-w-full whitespace-normal! text-start")}><Tx>Start:</Tx> <Tx>{job.open}</Tx> →</Link>
          )}
          <p className="mt-3 text-sm text-muted"><Tx>To see the same numbers on the real page, switch Guide on at the top of the screen.</Tx></p>
          <nav aria-label="Processes" className="mt-5 flex flex-wrap justify-between gap-3 border-t border-border pt-4">
            {before ? <Link href={url(role, before.key)} scroll={false} className={stepLink}>← <Tx>{before.name}</Tx></Link> : <span />}
            {after && <Link href={url(role, after.key)} scroll={false} className={stepLink}><span><Tx>Next process:</Tx> <Tx>{after.name}</Tx> →</span></Link>}
          </nav>
        </section>

        <section aria-labelledby="how-order" className="min-w-0 rounded-xl border border-border bg-surface p-4 shadow-xs">
          <h2 id="how-order" className="font-semibold text-ink"><Tx>The full order</Tx></h2>
          {marked ? (
            <>
              <p className="mt-1 text-xs text-muted">{journey!.project!.name}: {done} <Tx>of</Tx> {tracked} <Tx>done</Tx>. <Link href="/inspect/journey" className="text-burgundy underline"><Tx>Choose another project</Tx></Link></p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-sunken" aria-hidden="true"><div className="h-full bg-success" style={{ width: `${tracked ? (done / tracked) * 100 : 0}%` }} /></div>
            </>
          ) : (
            <p className="mt-1 text-xs text-muted"><Tx>Do them from top to bottom.</Tx></p>
          )}
          {phases.map((g) => (
            <div key={g.phase} className="mt-4">
              <h3 className="text-xs font-semibold text-muted"><Tx>{g.phase}</Tx></h3>
              <ol className="mt-1">
                {g.jobs.map((j) => (
                  <li key={j.key}>
                    <Link href={url(role, j.key)} scroll={false} aria-current={j === job ? "true" : undefined} className={cn("flex min-h-9 items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-ink hover:bg-surface-subtle [@media(pointer:coarse)]:min-h-11", j === job && "bg-brand-soft font-medium")}>
                      <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold", j.state === "done" ? "bg-success text-white" : j.state === "next" ? "bg-gold text-ink" : "bg-surface-sunken text-ink")}>{j.state === "done" ? "✓" : jobs.indexOf(j) + 1}</span>
                      <span className="min-w-0 flex-1"><Tx>{j.name}</Tx></span>
                      {j.state === "done" && <span className="sr-only"><Tx>Done</Tx></span>}
                      {j.state === "next" && <span className="shrink-0 rounded-full bg-gold px-1.5 py-0.5 text-xs font-medium"><Tx>Next</Tx></span>}
                      {j.state === "optional" && <span className="shrink-0 text-xs text-muted"><Tx>Optional</Tx></span>}
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </section>
      </div>

      <section aria-labelledby="how-pages">
        <h2 id="how-pages" className="text-lg font-semibold text-ink"><Tx>Every page explained</Tx></h2>
        <div className="mt-3 space-y-3">
          {groups.map((group) => (
            <details key={group} className="group rounded-lg border border-border bg-surface shadow-xs">
              <summary className={summary}>
                <span className="flex-1 font-semibold text-ink"><Tx>{group}</Tx></span>
                <span className="text-xs text-muted">{PAGE_GUIDES.filter((g) => g.group === group).length} <Tx>pages</Tx></span>
                {arrow}
              </summary>
              <ul className="divide-y divide-border border-t border-border px-4">
                {PAGE_GUIDES.filter((g) => g.group === group).map((g) => {
                  const href = pageHref(g);
                  return (
                    <li key={g.id} className="py-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                        <h3 className="text-sm font-semibold text-ink"><Tx>{g.title}</Tx></h3>
                        {href && <Link href={href} className="inline-flex min-h-8 items-center text-sm font-medium text-burgundy hover:underline [@media(pointer:coarse)]:min-h-11"><Tx>Open this page</Tx> →</Link>}
                      </div>
                      <p className="mt-1 text-sm text-muted"><Tx>{g.say}</Tx></p>
                      <Clicks actions={g.actions} />
                    </li>
                  );
                })}
              </ul>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
