import Link from "next/link";
import { T } from "@/components/domain/t";
import { Tx } from "@/components/domain/tx";
import { buttonVariants } from "@/components/ui/button";
import { isAdminStaff, requireSession } from "@/lib/auth/session";
import { loadSuggestions } from "@/lib/dashboard/suggestions";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** "What to do next": records waiting for this person, plus the one they worked on last. Streams in after the page. */
export async function WhatNextCard() {
  const session = await requireSession();
  const { todos, usual, last, next, incomplete } = await loadSuggestions(await createSupabaseServerClient(), session, isAdminStaff(session));
  if (todos.length === 0 && !last && !next && !incomplete) return null;
  return (
    <section aria-labelledby="what-next-title" className="mb-4 rounded-lg border border-border bg-surface p-4 shadow-xs sm:p-5">
      <h2 id="what-next-title" className="text-base font-semibold text-ink"><T>What to do next</T></h2>
      {incomplete && <p role="status" className="mt-1 text-sm text-warning"><T>Some counts could not be loaded, so this list may be incomplete. Refresh to try again.</T></p>}
      <ul className="mt-2 divide-y divide-border">
        {todos.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
            <span className="min-w-0 flex-1 basis-60 text-sm text-ink">
              <Tx>{t.text}</Tx>
              {t.id === usual && <span className="block text-xs text-muted"><T>First because this is the work you do most.</T></span>}
            </span>
            <Link href={t.href} prefetch={false} data-guide="today-first" className={buttonVariants({ size: "sm", variant: "outline" })}>
              <Tx>{t.action}</Tx>
            </Link>
          </li>
        ))}
        {last && (
          <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
            <span className="min-w-0 flex-1 basis-60 text-sm text-ink">
              <T>Go on where you stopped</T>
              <span className="block text-xs text-muted [overflow-wrap:anywhere]">{last.summary}</span>
            </span>
            <Link href={last.href} prefetch={false} className={buttonVariants({ size: "sm", variant: "outline" })}>
              <T>Continue</T>
            </Link>
          </li>
        )}
        {next && (
          <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
            <span className="min-w-0 flex-1 basis-60 text-sm text-ink">
              <Tx>{next.text}</Tx>
              <span className="block text-xs text-muted"><T>You usually do this next.</T></span>
            </span>
            <Link href={next.href} prefetch={false} className={buttonVariants({ size: "sm", variant: "outline" })}>
              <T>Open</T>
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}
