"use client";

import Link from "next/link";
import { useState } from "react";
import { useActionState } from "@/lib/hooks/use-action-state";
import { finishProjectAction, getFinishCheckAction, type FinishCheck, type FinishProjectState } from "@/lib/projects/finish-actions";
import { Tx } from "@/components/domain/tx";
import { SlowNote } from "@/components/domain/slow-note";
import { Button, buttonVariants } from "@/components/ui/button";

const initialState: FinishProjectState = { error: null, remaining: [], done: false };

/**
 * Admin only: one button for the end of a project. First press shows what is still open, each with a link to fix
 * it; when nothing is open, the second press completes the project and compiles the final Data Book.
 */
export function FinishProject({ projectId }: { projectId: string }) {
  const [check, setCheck] = useState<FinishCheck | null>(null);
  const [checking, setChecking] = useState(false);
  /** "Finish project now" was pressed after the last check, so its message still counts. */
  const [answered, setAnswered] = useState(false);
  // The newest answer is the one shown, whichever button it came from.
  const [state, formAction, pending] = useActionState(async (prev: FinishProjectState, form: FormData) => {
    setAnswered(true);
    const next = await finishProjectAction(prev, form);
    setCheck({ error: null, remaining: next.remaining });
    return next;
  }, initialState);
  const bookHref = `/inspect/projects/${projectId}?tab=data-book`;

  async function runCheck() {
    setChecking(true);
    setAnswered(false);
    setCheck(await getFinishCheckAction(projectId).catch(() => ({ error: "Could not check the project. Try again.", remaining: [] })));
    setChecking(false);
  }

  if (state.done) {
    return (
      <div role="status" className="w-full rounded-lg border-2 border-success/60 bg-success/5 p-4">
        <p className="font-semibold text-ink"><Tx>Project finished. The final Data Book is ready.</Tx></p>
        <p className="mt-1 text-sm text-muted"><Tx>Last step: check the Data Book, then issue it to the client for signature.</Tx></p>
        <Link href={bookHref} className={buttonVariants({ className: "mt-3" })}><Tx>Open the Data Book</Tx></Link>
      </div>
    );
  }

  if (!check) {
    return (
      <Button type="button" variant="outline" data-guide="finish-project" onClick={() => void runCheck()} disabled={checking}>
        <Tx>{checking ? "Checking…" : "Finish project"}</Tx>
      </Button>
    );
  }

  const error = (answered ? state.error : null) ?? check.error;
  const { remaining } = check;
  return (
    <section aria-labelledby="finish-project-title" className="w-full rounded-lg border border-border bg-surface p-4 shadow-xs">
      <h2 id="finish-project-title" className="font-semibold text-ink"><Tx>Finish project</Tx></h2>
      {check.error ? null : remaining.length > 0 ? (
        <>
          <p className="mt-1 text-sm text-muted"><Tx>Do these first. Then press Check again.</Tx></p>
          <ul className="mt-2 divide-y divide-border">
            {remaining.map((r) => (
              <li key={r.label} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
                <span className="min-w-0">
                  <span className="font-medium text-ink"><Tx>{r.label}</Tx></span>
                  <span className="block text-xs text-muted"><Tx>{r.detail}</Tx></span>
                </span>
                <Link href={r.href} className={buttonVariants({ size: "sm", variant: "outline" })}><Tx>Open</Tx></Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-1 text-sm text-ink">
          <Tx>Everything is done. This sets the project to Completed, closes it for changes by non-Admins, and compiles the final Data Book.</Tx>
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!check.error && remaining.length === 0 ? (
          <form action={formAction}>
            <input type="hidden" name="project_id" value={projectId} />
            <Button type="submit" disabled={pending}><Tx>{pending ? "Finishing…" : "Finish project now"}</Tx></Button>
          </form>
        ) : (
          <Button type="button" onClick={() => void runCheck()} disabled={checking}><Tx>{checking ? "Checking…" : "Check again"}</Tx></Button>
        )}
        <Button type="button" variant="outline" onClick={() => setCheck(null)} disabled={pending}><Tx>Close</Tx></Button>
        <SlowNote active={pending} text="Checking every record and locking the book." />
      </div>
    </section>
  );
}
