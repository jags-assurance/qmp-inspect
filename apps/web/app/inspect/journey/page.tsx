import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { loadJourney } from "@/lib/journey/load";
import { journeyProgress, journeyPhases, ROLE_TITLE } from "@/lib/journey/steps";
import { getTranslator } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Tx } from "@/components/domain/tx";
import { cn } from "@/lib/cn";
import { JourneyLink } from "./journey-link";

export const metadata: Metadata = { title: "Workflow" };
export const maxDuration = 300;

export default async function JourneyPage({ searchParams }: { searchParams: Promise<{ org?: string; project?: string }> }) {
  const tl = await getTranslator();
  const session = await requireSession();
  const sp = await searchParams;
  const journey = await loadJourney(session, sp);
  if (!journey) {
    return (
      <div className="space-y-3" role="alert">
        <PageHeader title={<Tx>Workflow</Tx>} />
        <p className="rounded-lg border border-warning/60 bg-warning/10 p-4 text-sm text-ink">
          <Tx>The workflow could not be loaded just now (the database was slow). Reload the page in a moment.</Tx>
        </p>
      </div>
    );
  }
  const { admin, role, orgList, org, projectList, project, steps, missed } = journey;
  const pid = project?.id ?? null;
  const phases = journeyPhases(steps);
  const progress = journeyProgress(steps);
  const next = steps.find((s) => s.state === "next") ?? null;
  const ctx = JSON.stringify({ org: org?.id ?? null, project: pid });

  return (
    <div className="space-y-6">
      <PageHeader
        title={<Tx>Workflow</Tx>}
        subtitle={<Tx>{`${ROLE_TITLE[role]}. Open a step, finish it, and come back here.`}</Tx>}
      />

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
        {admin && (
        <label className="w-full min-w-0 text-sm sm:w-auto">
          <span className="mb-1 block font-medium text-ink"><Tx>Organisation</Tx></span>
          <select name="org" defaultValue={org?.id ?? ""} className="min-h-11 w-full max-w-full rounded-md border border-control-border bg-surface px-3 text-sm">
            {orgList.map((o) => (<option key={o.id} value={o.id}>{o.name}</option>))}
          </select>
        </label>
        )}
        <label className="w-full min-w-0 text-sm sm:w-auto">
          <span className="mb-1 block font-medium text-ink"><Tx>Project</Tx></span>
          <select name="project" defaultValue={pid ?? ""} className="min-h-11 w-full max-w-full rounded-md border border-control-border bg-surface px-3 text-sm">
            {projectList.length === 0 && <option value="">{tl("(none yet)")}</option>}
            {projectList.map((p) => (<option key={p.id} value={p.id}>{p.project_number} — {p.name}</option>))}
          </select>
        </label>
        <button type="submit" className={buttonVariants({ variant: "outline" })}><Tx>Show</Tx></button>
        <p className="ms-auto text-sm text-muted">
          {progress.done} / {progress.total} <Tx>required steps done</Tx>
        </p>
      </form>
      <div className="h-2 overflow-hidden rounded-full bg-surface-subtle" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}>
        <div className="h-full bg-success" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
      </div>

      {missed > 0 && (
        <p role="alert" className="rounded-lg border border-warning/60 bg-warning/10 p-3 text-sm text-ink">
          <Tx>Some progress numbers could not be loaded just now (the database was slow), so a step may look unfinished. Reload the page in a moment.</Tx>
        </p>
      )}

      {next && (
        <section aria-label="Do this next" className="rounded-lg border-2 border-success/60 bg-success/5 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-success"><Tx>Do this next</Tx></p>
          <h2 className="mt-1 text-lg font-semibold text-ink"><Tx>{next.title}</Tx></h2>
          <p className="mt-1 text-sm text-muted"><Tx>{next.help}</Tx></p>
          <div className="mt-3">
            <JourneyLink href={next.href} ctx={ctx} stepTitle={next.title} className={buttonVariants({ variant: "primary" })}>
              {next.action} →
            </JourneyLink>
          </div>
        </section>
      )}
      {!next && (
        <p className="rounded-lg border border-success/60 bg-success/5 p-4 text-sm text-ink"><Tx>All required steps are done. The project is handed over.</Tx></p>
      )}

      {phases.map((phase, i) => {
        const items = steps.filter((s) => s.phase === phase);
        return (
          <section key={phase} className="space-y-2">
            <h2 className="text-base font-semibold text-ink">
              <span className="me-2 text-muted">{i + 1}.</span><Tx>{phase}</Tx>
            </h2>
            <ol className="divide-y divide-border rounded-lg border border-border bg-surface">
              {items.map((s) => (
                <li key={s.key} className={cn("flex flex-wrap items-start gap-3 p-4", s.state === "next" && "bg-success/5")}>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold",
                      s.state === "done" ? "border-success bg-success text-white" : s.state === "next" ? "border-success bg-success/15 text-success" : "border-control-border text-muted"
                    )}
                  >
                    {s.state === "done" ? "✓" : ""}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                      <Tx>{s.title}</Tx>
                      {s.optional && <Badge tone="neutral"><Tx>Optional</Tx></Badge>}
                      {s.state === "done" && <Badge tone="success"><Tx>Done</Tx></Badge>}
                      {s.state === "next" && <Badge tone="info"><Tx>Next</Tx></Badge>}
                    </p>
                    <p className="mt-0.5 text-sm text-muted"><Tx>{s.help}</Tx></p>
                    {s.note && <p className="mt-0.5 text-xs text-muted">{s.note}</p>}
                    {s.needsProject && !pid && <p className="mt-0.5 text-xs text-warning"><Tx>Create the project first.</Tx></p>}
                  </div>
                  <JourneyLink
                    href={s.href}
                    ctx={ctx}
                    stepTitle={s.title}
                    className={buttonVariants({ variant: s.state === "next" ? "primary" : "outline" })}
                  >
                    {s.state === "done" ? "Open" : s.action}
                  </JourneyLink>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
      <p className="text-sm text-muted">
        <Tx>Need a reminder of what each area does?</Tx> <Link href="/inspect/guide" className="underline"><Tx>Open the guide</Tx></Link>.
      </p>
    </div>
  );
}
