import Link from "next/link";
import { T } from "@/components/domain/t";
import { Tx } from "@/components/domain/tx";
import { buttonVariants } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { isAdminStaff, requireSession } from "@/lib/auth/session";
import { loadNextSteps } from "@/lib/dashboard/next-steps";
import { loadSuggestions } from "@/lib/dashboard/suggestions";
import { buildWorkList, byUrgency, MAX_TO_START, type WorkChecklist, type WorkInput, type WorkItem } from "@/lib/dashboard/work-list";
import { loadHeldItems, loadOpenWork } from "@/lib/checklists/open-work";
import { loadMyParties } from "@/lib/projects/my-parties";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const SHOWN = 6;

function Row({ item, n }: { item: WorkItem; n: number }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-control-border text-xs font-bold text-muted">{n}</span>
      <span className="min-w-0 flex-1 basis-52">
        <span className="block text-sm font-medium text-ink [overflow-wrap:anywhere]"><Tx>{item.title}</Tx></span>
        <Meta item={item} />
      </span>
      <Link href={item.href} prefetch={false} className={buttonVariants({ size: "sm", variant: "outline", className: "ms-10 sm:ms-0" })}>
        <Tx>{item.action}</Tx>
      </Link>
    </li>
  );
}

function Meta({ item }: { item: WorkItem }) {
  if (!item.meta && !item.badge) return null;
  return (
    <span className="mt-0.5 block text-xs text-muted [overflow-wrap:anywhere]">
      {item.badge && <span className="me-2 font-semibold text-danger"><Tx>{item.badge}</Tx></span>}
      {item.meta && <Tx>{item.meta}</Tx>}
    </span>
  );
}

/** The settings page of the first organisation that still has automatic notices off; null when none has (or the setting cannot be read). */
async function loadAutoNoticeHref(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>): Promise<string | null> {
  const { data } = await supabase
    .from("organizations")
    .select("id")
    .eq("auto_notify_signoffs" as never, false as never)
    .order("name")
    .limit(1)
    .returns<{ id: string }[]>();
  return data?.[0] ? `/inspect/settings?section=numbering&org=${data[0].id}` : null;
}

/** The inspections this Field Engineer can do, earliest planned day first. Holds are looked up only for those near the top. */
async function loadInspections(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string): Promise<WorkChecklist[]> {
  const open = (await loadOpenWork(supabase, userId)).sort((a, b) => (a.plannedDate ?? "9999").localeCompare(b.plannedDate ?? "9999"));
  const next = open.filter((w) => w.status !== "in_progress").sort(byUrgency).slice(0, MAX_TO_START * 10);
  const held = await loadHeldItems(supabase, next);
  return open.map((w) => ({ ...w, held: held.has(w.itemId) }));
}

/** "What to do next" for JAGS staff: one numbered list, with the first job large and green. Streams in after the page. */
export async function WorkListCard(props: Omit<WorkInput, "signoffs" | "todos" | "today" | "autoNoticeHref" | "checklists">) {
  const session = await requireSession();
  const supabase = await createSupabaseServerClient();
  const admin = isAdminStaff(session);
  const [found, autoNoticeHref, signoffs, checklists] = await Promise.all([
    loadSuggestions(supabase, session, admin),
    admin ? loadAutoNoticeHref(supabase) : null,
    // The companies this person is linked to themselves (the JAGS party): those points are theirs to sign.
    loadMyParties(supabase, session.userId)
      .then((mine) => loadNextSteps(supabase, { partyIds: mine.map((p) => p.id), staff: true }))
      .catch(() => null),
    admin
      ? []
      : loadInspections(supabase, session.userId).catch((err) => {
          console.error("[home] could not read the open inspections:", err);
          return null;
        }),
  ]);
  const [first, ...rest] = buildWorkList({ ...props, checklists: checklists ?? [], autoNoticeHref, signoffs: signoffs ?? { items: [], total: 0, notify: null }, todos: found.todos, today: new Date().toISOString().slice(0, 10) });
  const incomplete = signoffs === null || checklists === null || found.incomplete;
  // The last record worked on, or the usual next action: only when the list does not already lead there.
  const extra = found.last ? { text: "Go on where you stopped", note: found.last.summary, href: found.last.href } : found.next ? { text: found.next.text, note: "You usually do this next.", href: found.next.href } : null;
  const showExtra = extra && ![first, ...rest].some((i) => i?.href === extra.href);

  return (
    <section aria-labelledby="work-list-title" className="rounded-lg border border-border bg-surface p-4 shadow-xs sm:p-5">
      <h2 id="work-list-title" className="text-base font-semibold text-ink"><T>What to do next</T></h2>
      {incomplete && <p role="status" className="mt-1 text-sm text-warning"><T>Some counts could not be loaded, so this list may be incomplete. Refresh to try again.</T></p>}

      {first ? (
        <div className="mt-3 flex flex-col gap-4 rounded-lg border-2 border-success/60 bg-success/5 p-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-success"><T>1. Do this now</T></p>
            <p className="mt-1 text-lg font-semibold text-ink [overflow-wrap:anywhere]"><Tx>{first.title}</Tx></p>
            <Meta item={first} />
          </div>
          <Link href={first.href} prefetch={false} data-guide="today-first" className={buttonVariants({ size: "lg", className: "w-full shrink-0 bg-success hover:bg-success/90 sm:w-auto" })}>
            <Tx>{first.action}</Tx> →
          </Link>
        </div>
      ) : !incomplete ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-ink">
          <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-success text-xs font-bold text-white">✓</span>
          <T>Nothing is waiting for you. Go on with the project step below.</T>
        </p>
      ) : null}

      {rest.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold text-ink"><T>After that, in this order</T></h3>
          <ol className="mt-1 divide-y divide-border">
            {rest.slice(0, SHOWN - 1).map((item, i) => <Row key={item.id} item={item} n={i + 2} />)}
          </ol>
          {rest.length > SHOWN - 1 && (
            <Disclosure summary={<><T>Show the rest</T> ({rest.length - SHOWN + 1})</>} bodyClassName="">
              <ol className="divide-y divide-border">
                {rest.slice(SHOWN - 1).map((item, i) => <Row key={item.id} item={item} n={i + SHOWN + 1} />)}
              </ol>
            </Disclosure>
          )}
        </>
      )}

      {showExtra && (
        <p className="mt-3 border-t border-border pt-3 text-sm text-muted [overflow-wrap:anywhere]">
          <Link href={extra.href} prefetch={false} className="font-medium text-brand hover:underline"><Tx>{extra.text}</Tx></Link>: <Tx>{extra.note}</Tx>
        </p>
      )}
    </section>
  );
}
