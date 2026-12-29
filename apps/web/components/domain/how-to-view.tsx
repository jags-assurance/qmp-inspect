import Link from "next/link";
import { cn } from "@/lib/cn";
import { buttonVariants } from "@/components/ui/button";
import { GUIDE_VERB, ownWords } from "@/lib/guide/clicks";
import { GUIDE_ROLES, jobsFor, openingJob, type JobState } from "@/lib/guide/jobs";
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
};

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

  return (
    <div className="max-w-4xl space-y-8">
      <section aria-labelledby="how-role">
        <h2 id="how-role" className="text-lg font-semibold text-ink"><Tx>Who are you?</Tx></h2>
        <nav aria-label="Role" className="mt-3 flex flex-wrap gap-2">
          {GUIDE_ROLES.map((r) => (
            <Link
              key={r.key}
              href={url(r.key, job.key)}
              scroll={false}
              aria-current={r.key === role ? "true" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium",
                r.key === role ? "border-burgundy bg-burgundy text-white" : "border-border bg-surface text-ink hover:border-burgundy/40"
              )}
            >
              <Tx>{r.label}</Tx>
              {r.key === own && <span className={cn("rounded-full px-1.5 py-0.5 text-xs", r.key === role ? "bg-gold text-ink" : "bg-brand-soft text-burgundy")}><Tx>You</Tx></span>}
            </Link>
          ))}
        </nav>
        <p className="mt-3 text-sm text-muted"><Tx>{chosen.part}</Tx></p>
      </section>

      <section aria-label="Process" className="rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-6">
        <ProcessPicker value={job.key} options={jobs.map((j) => ({ key: j.key, label: j.name, href: url(role, j.key) }))} />
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-5">
          <h2 className="text-lg font-semibold text-ink">{at + 1}. <Tx>{job.name}</Tx></h2>
          {job.state && <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", STATE[job.state].cls)}><Tx>{STATE[job.state].word}</Tx></span>}
        </div>
        <p className="mt-1 text-sm text-muted"><Tx>{job.why}</Tx></p>
        {job.notes.length > 0 && journey?.project && (
          <p className="mt-1 text-sm text-ink"><Tx>Now in</Tx> {journey.project.name}: {job.notes.join(" · ")}</p>
        )}
        {job.yours === 0 && <p className="mt-3 rounded-md bg-surface-subtle px-3 py-2 text-sm text-ink"><Tx>You have nothing to do here. These steps are done by others.</Tx></p>}

        <ol className="mt-5 space-y-5">
          {job.steps.map((s, i) => {
            const mine = s.roles.includes(role);
            return (
              <li key={s.id} className={cn("border-s-4 ps-4", mine ? "border-burgundy" : "border-border")}>
                <h3 className="text-sm font-semibold text-ink"><Tx>Step</Tx> {i + 1}. <Tx>{s.title}</Tx></h3>
                <p className="mt-0.5 text-xs text-muted">
                  {mine && <span className="me-1.5 rounded-full bg-gold px-2 py-0.5 font-medium text-ink"><Tx>Your step</Tx></span>}
                  <Tx>Done by:</Tx> <Tx>{s.who}</Tx>
                </p>
                <p className="mt-1.5 text-sm text-ink"><Tx>{s.say}</Tx></p>
                <Clicks actions={s.actions.filter((a) => !a.fallback)} />
                {s.href && canOpen(s.href) && job.steps.length > 1 && (
                  <Link href={s.href} className="mt-1 inline-flex min-h-8 items-center text-sm font-medium text-burgundy hover:underline [@media(pointer:coarse)]:min-h-11"><Tx>Open this page</Tx> →</Link>
                )}
              </li>
            );
          })}
        </ol>
        <p className="mt-5 rounded-md bg-success-soft px-3 py-2 text-sm text-success">✓ <Tx>Finished when:</Tx> <Tx>{job.done}</Tx></p>
        <div className="mt-5 flex flex-wrap gap-3">
          {job.yours > 0 && canOpen(job.href) && (
            <Link href={job.href} className={cn(buttonVariants({ variant: "primary" }), "h-auto max-w-full whitespace-normal! text-start")}><Tx>Start:</Tx> <Tx>{job.open}</Tx> →</Link>
          )}
          {after && <Link href={url(role, after.key)} scroll={false} className={cn(buttonVariants({ variant: "outline" }), "h-auto max-w-full whitespace-normal! text-start")}><Tx>Next process:</Tx> <Tx>{after.name}</Tx> →</Link>}
        </div>
        <p className="mt-4 text-sm text-muted"><Tx>To see the same numbers on the real page, switch Guide on at the top of the screen.</Tx></p>
      </section>

      <section aria-labelledby="how-order">
        <h2 id="how-order" className="text-lg font-semibold text-ink"><Tx>The best order, from start to finish</Tx></h2>
        <p className="mt-1 text-sm text-muted">
          {journey?.project && !journey.missed ? <><Tx>Marked for the project</Tx> <span className="font-medium text-ink">{journey.project.name}</span>. <Link href="/inspect/journey" className="text-burgundy underline"><Tx>Choose another project</Tx></Link></> : <Tx>Each one needs the one before it, unless it says any time.</Tx>}
        </p>
        <ol className="mt-3 divide-y divide-border rounded-lg border border-border bg-surface shadow-xs">
          {jobs.map((j, n) => (
            <li key={j.key}>
              <Link href={url(role, j.key)} scroll={false} aria-current={j === job ? "true" : undefined} className={cn("flex min-h-12 items-center gap-3 px-4 py-2 text-sm hover:bg-surface-subtle", j === job && "bg-brand-soft")}>
                <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold", j.state === "done" ? "bg-success text-white" : j.yours ? "bg-burgundy text-white" : "bg-surface-sunken text-ink")}>{j.state === "done" ? "✓" : n + 1}</span>
                <span className="min-w-0 flex-1 font-medium text-ink"><Tx>{j.name}</Tx></span>
                {j.state && <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", STATE[j.state].cls)}><Tx>{STATE[j.state].word}</Tx></span>}
                {!j.state && j.journey.length === 0 && <span className="shrink-0 text-xs text-muted"><Tx>Any time</Tx></span>}
              </Link>
            </li>
          ))}
        </ol>
      </section>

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
