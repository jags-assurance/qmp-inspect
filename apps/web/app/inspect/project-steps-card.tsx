import Link from "next/link";
import { T } from "@/components/domain/t";
import { Tx } from "@/components/domain/tx";
import { buttonVariants } from "@/components/ui/button";
import { requireSession } from "@/lib/auth/session";
import { loadJourney } from "@/lib/journey/load";
import { journeyPhases, journeyProgress } from "@/lib/journey/steps";
import { cn } from "@/lib/cn";
import { JourneyLink } from "./journey/journey-link";

/** Where the project stands, on the home page: its stages in order, the stage it is in, and the next step. */
export async function ProjectStepsCard() {
  const journey = await loadJourney(await requireSession(), {}).catch(() => null);
  if (!journey) return null;
  const { steps, org, project, missed } = journey;
  const next = steps.find((s) => s.state === "next") ?? null;
  const progress = journeyProgress(steps);
  const phases = journeyPhases(steps);
  const at = next ? phases.indexOf(next.phase) : phases.length;

  return (
    <section aria-labelledby="project-steps-title" className="rounded-lg border border-border bg-surface p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="project-steps-title" className="min-w-0 text-base font-semibold text-ink [overflow-wrap:anywhere]">
          <T>Project steps</T>{project ? `: ${project.project_number} — ${project.name}` : ""}
        </h2>
        <p className="text-sm text-muted">{progress.done} <T>of</T> {progress.total} <T>steps done</T></p>
      </div>
      {missed > 0 && <p role="status" className="mt-1 text-sm text-warning"><T>Some counts could not be loaded, so a step may look unfinished. Refresh to try again.</T></p>}

      <ol className="mt-3 flex flex-col gap-2 md:flex-row">
        {phases.map((phase, i) => (
          <li
            key={phase}
            aria-current={i === at ? "step" : undefined}
            className={cn(
              "flex flex-1 items-center gap-2 rounded-md border px-3 py-2 text-sm",
              i < at ? "border-success/40 bg-success-soft text-ink" : i === at ? "border-2 border-success font-semibold text-ink" : "border-border text-muted"
            )}
          >
            <span aria-hidden="true" className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold", i < at ? "bg-success text-white" : i === at ? "border-2 border-success text-success" : "border-2 border-control-border")}>
              {i < at ? "✓" : i + 1}
            </span>
            <Tx>{phase}</Tx>
            {i < at && <span className="sr-only"><T>(done)</T></span>}
          </li>
        ))}
      </ol>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          {next ? (
            <>
              <p className="text-sm font-medium text-ink"><T>Next step:</T> <Tx>{next.title}</Tx></p>
              <p className="mt-0.5 text-sm text-muted"><Tx>{next.help}</Tx>{next.note ? ` (${next.note})` : ""}</p>
            </>
          ) : (
            <p className="text-sm text-ink"><T>All required steps are done.</T></p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {next && (
            <JourneyLink href={next.href} ctx={JSON.stringify({ org: org?.id ?? null, project: project?.id ?? null })} stepTitle={next.title} className={buttonVariants({ variant: "outline" })}>
              <Tx>{next.action}</Tx>
            </JourneyLink>
          )}
          <Link href="/inspect/journey" className={buttonVariants({ variant: "link" })}><T>See all steps</T></Link>
        </div>
      </div>
    </section>
  );
}
