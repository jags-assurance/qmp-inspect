import Link from "next/link";
import { redirect } from "next/navigation";
import { T } from "@/components/domain/t";
import { PageGuide } from "@/components/domain/page-guide";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { FILTER_CONTROL_CLASS } from "@/components/ui/filter-styles";
import { PageHeader } from "@/components/ui/page-header";
import { FilterBar, FilterField } from "@/components/ui/toolbar";
import { requireSession } from "@/lib/auth/session";
import { cn } from "@/lib/cn";
import { getTranslator } from "@/lib/i18n/server";
import { loadPlannerJobs, PLANNER_LIMIT, type Job } from "@/lib/planner/load";
import { addDays, daysFrom, groupJobs, isDay, parseView, VIEW_DAYS, workload, type JobStatus, type PlannerView } from "@/lib/planner/logic";
import { withActiveProject } from "@/lib/projects/active-project";
import { getActiveProjectId } from "@/lib/projects/active-project-server";
import { fetchProjectTimeZones } from "@/lib/projects/timezone";
import { todayInTimeZone } from "@/lib/registers/status";
import { formatDay } from "@/lib/signoff/notice-text";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PlanEditor } from "./plan-editor";

const VIEWS: [PlannerView, string][] = [["today", "Today"], ["week", "7 days"], ["two-weeks", "14 days"]];
const STATUS: Record<JobStatus, { label: string; tone: "success" | "danger" | "gold" | "neutral" }> = {
  done: { label: "Done", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  in_progress: { label: "In progress", tone: "gold" },
  not_started: { label: "Not started", tone: "neutral" },
};
const UNDATED_SHOWN = 30;

function JobRow({ job, names, today, showDate }: { job: Job; names: Map<string, string>; today: string; showDate?: boolean }) {
  const open = job.status !== "done";
  const status = STATUS[job.status];
  return (
    <li className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center">
      <div className="min-w-0 flex-1">
        <Link href={job.templateId ? `/inspect/checklists/${job.templateId}` : `/inspect/itps/${job.itpId}?activity=${job.itemId}`} className="text-sm font-medium text-ink underline-offset-2 hover:underline">
          {job.itemNumber}. {job.activity}
        </Link>
        <p className="mt-0.5 text-xs text-muted [overflow-wrap:anywhere]">
          {job.projectName} · {job.itpNumber}
          {job.place ? ` · ${job.place}` : ""}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Badge tone={status.tone}><T>{status.label}</T></Badge>
          {showDate && job.plannedDate && <Badge tone="danger"><T>Planned:</T> {formatDay(job.plannedDate)}</Badge>}
          {open && job.held && <Badge tone="warning"><T>Hold not released</T></Badge>}
          {job.tellNow && <Link href={`/inspect/itps/${job.itpId}?activity=${job.itemId}`} className="text-xs font-medium text-danger underline underline-offset-2"><T>{job.tellNow}</T></Link>}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 md:w-72 md:justify-end">
        <span className={cn("min-w-0 truncate text-sm", job.assigneeId ? "text-ink" : "text-muted")}>
          {job.assigneeId ? (names.get(job.assigneeId) ?? <T>Assigned</T>) : <T>Nobody yet</T>}
        </span>
        {open && (
          <PlanEditor itemId={job.itemId} activity={job.activity} plannedDate={job.plannedDate} today={today} person={{ templateId: job.templateId ?? "", assigneeId: job.assigneeId }} label={job.plannedDate ? "Change" : "Set date"} />
        )}
      </div>
    </li>
  );
}

function JobList({ jobs, ...rest }: { jobs: Job[]; names: Map<string, string>; today: string; showDate?: boolean }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
      {jobs.map((j) => <JobRow key={j.itemId} job={j} {...rest} />)}
    </ul>
  );
}

export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ view?: string; from?: string; project?: string; person?: string }> }) {
  const tl = await getTranslator();
  const session = await requireSession();
  if (!session.isJagsStaff) redirect("/inspect");
  const sp = withActiveProject(await searchParams, await getActiveProjectId());
  const supabase = await createSupabaseServerClient();

  const { data: projectRows } = await supabase.from("projects").select("id, name").in("status", ["draft", "active", "on_hold"]).order("name").limit(500);
  const projects = projectRows ?? [];
  const projectId = projects.find((p) => p.id === sp.project)?.id ?? "";

  // "Today" is the site's day: the chosen project's time zone, or the first one known.
  const zones = await fetchProjectTimeZones(supabase, projectId ? [projectId] : projects.map((p) => p.id));
  const today = todayInTimeZone(zones.values().next().value).toISOString().slice(0, 10);
  const view = parseView(sp.view);
  const span = VIEW_DAYS[view];
  const from = isDay(sp.from) ? sp.from : today;
  const days = daysFrom(from, span);
  const until = days[days.length - 1] > today ? days[days.length - 1] : today;

  const { jobs, names, limited } = await loadPlannerJobs(supabase, { until, projectId });
  const person = sp.person === "none" || sp.person === "me" || names.has(sp.person ?? "") ? sp.person! : "";
  const wanted = person === "me" ? session.userId : person;
  const shown = !person ? jobs : jobs.filter((j) => (person === "none" ? !j.assigneeId : j.assigneeId === wanted));
  const { late, byDay, undated } = groupJobs(shown, days, today);
  const inView = groupJobs(jobs, days, today);
  const load = workload([...inView.late, ...[...inView.byDay.values()].flat()]);

  const hrefFor = (o: Record<string, string>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ view: view === "week" ? "" : view, from: from === today ? "" : from, person, ...o })) if (v) params.set(k, v);
    // An empty project means "all projects", so it is always written out.
    params.set("project", projectId);
    return `/inspect/planner?${params}`;
  };
  const chip = "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium";
  const chipOn = "border-burgundy bg-burgundy text-white";
  const chipOff = "border-control-border bg-surface text-ink";
  const rows = { names, today };

  return (
    <div className="max-w-5xl 2xl:max-w-7xl">
      <PageHeader
        title={<T>Planner</T>}
        subtitle={<T>Who inspects what, and on which day.</T>}
        guide={
          <PageGuide
            title={tl("Planner: how this works")}
            points={[
              "It lists the activities of approved ITPs by planned date.",
              "Press Change to move the date or choose who does the work. The ITP keeps its revision.",
              "The person and the parties already asked to come are told about a new date.",
              "Late work stays at the top until it is done or gets a new date.",
            ]}
          />
        }
      />

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {VIEWS.map(([k, label]) => (
          <Link key={k} href={hrefFor({ view: k === "week" ? "" : k })} aria-current={view === k ? "true" : undefined} className={cn(chip, view === k ? chipOn : chipOff)}>
            <T>{label}</T>
          </Link>
        ))}
        <span className="flex gap-2 sm:ms-auto">
          <Link href={hrefFor({ from: addDays(from, -span) })} className={buttonVariants({ variant: "outline" })}>← <T>Earlier</T></Link>
          {from !== today && <Link href={hrefFor({ from: "" })} className={buttonVariants({ variant: "outline" })}><T>Back to today</T></Link>}
          <Link href={hrefFor({ from: addDays(from, span) })} className={buttonVariants({ variant: "outline" })}><T>Later</T> →</Link>
        </span>
      </div>

      <form method="get" action="/inspect/planner" className="mt-4">
        {view !== "week" && <input type="hidden" name="view" value={view} />}
        {from !== today && <input type="hidden" name="from" value={from} />}
        <FilterBar
          activeCount={[projectId, person].filter(Boolean).length}
          clearHref={projectId || person ? "/inspect/planner?project=" : undefined}
          filters={
            <div className="flex w-full flex-col gap-4 md:w-auto md:flex-row md:flex-wrap md:items-end md:gap-3">
              <FilterField label={<T>Project</T>}>
                <select name="project" defaultValue={projectId} className={FILTER_CONTROL_CLASS}>
                  <option value="">{tl("All projects")}</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </FilterField>
              <FilterField label={<T>Person</T>}>
                <select name="person" defaultValue={person} className={FILTER_CONTROL_CLASS}>
                  <option value="">{tl("Everybody")}</option>
                  <option value="me">{tl("Me")}</option>
                  <option value="none">{tl("Nobody yet")}</option>
                  {[...names].filter(([id]) => id !== session.userId).sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </FilterField>
              <Button type="submit" className="w-full md:w-auto"><T>Apply</T></Button>
            </div>
          }
        />
      </form>

      {load.length > 0 && (
        <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          <span className="font-medium text-ink"><T>Open work in these days:</T></span>
          {load.map((l) => (
            <span key={l.id || "none"}>{l.id ? (names.get(l.id) ?? <T>Assigned</T>) : <T>Nobody yet</T>} <strong className="text-ink">{l.count}</strong></span>
          ))}
        </p>
      )}
      {limited && <p className="mt-3 text-sm text-muted"><T>There is more work than this page can show. Choose one project to see all of it.</T> ({PLANNER_LIMIT})</p>}

      <div className="mt-6 space-y-6">
        {late.length > 0 && (
          <section aria-labelledby="late">
            <h2 id="late" className="mb-2 text-base font-semibold text-danger"><T>Late</T> ({late.length})</h2>
            <JobList jobs={late} showDate {...rows} />
          </section>
        )}
        {days.map((d) => {
          const list = byDay.get(d)!;
          return (
            <section key={d} aria-labelledby={`day-${d}`} className={cn(list.length === 0 && "flex flex-wrap items-baseline gap-x-3")}>
              <h2 id={`day-${d}`} className={cn("text-base font-semibold", list.length ? "mb-2 text-ink" : "text-muted")}>
                {d === today && <><T>Today</T> · </>}{formatDay(d)}{list.length > 0 && ` (${list.length})`}
              </h2>
              {list.length === 0 ? <p className="text-sm text-muted"><T>No work planned</T></p> : <JobList jobs={list} {...rows} />}
            </section>
          );
        })}
        {undated.length > 0 && (
          <section aria-labelledby="undated">
            <h2 id="undated" className="mb-2 text-base font-semibold text-ink"><T>No date yet</T> ({undated.length})</h2>
            <JobList jobs={undated.slice(0, UNDATED_SHOWN)} {...rows} />
            {undated.length > UNDATED_SHOWN && <p className="mt-2 text-sm text-muted"><T>Only the first ones are listed. Choose a project, or give these a date and the next ones appear.</T></p>}
          </section>
        )}
      </div>
    </div>
  );
}
