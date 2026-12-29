"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { useUrlPanel } from "@/components/ui/side-panel";
import { cn } from "@/lib/cn";
import { Tx } from "@/components/domain/tx";
import { useTranslate } from "@/lib/i18n/locale-context";
import { Button } from "@/components/ui/button";

export type TodayKind = "inspection" | "hold" | "signoff" | "ncr" | "acceptance" | "review" | "proposal" | "assignment" | "punch";

export interface TodayItem {
  id: string;
  kind: TodayKind;
  title: string;
  meta?: string;
  /** Short end-hand label, e.g. "3d overdue" or "Due 12/10/2026". */
  badge?: string;
  /** 2 = overdue / blocking, 1 = due today / needs a response, 0 = routine. Drives grouping. */
  urgency: 0 | 1 | 2;
  /** Where the row goes when it has no side panel. */
  href?: string;
  /** If set, the row opens `?panel=<value>` (the dashboard's own side panel) instead of navigating. */
  panel?: string;
  actionLabel?: string;
}

const KIND_LABEL: Record<TodayKind, string> = {
  inspection: "Inspection",
  hold: "Hold point",
  signoff: "Sign-off",
  ncr: "NCR",
  acceptance: "ITP acceptance",
  review: "Review",
  proposal: "Proposal",
  assignment: "Assignment",
  punch: "Punch item",
};

const KIND_TONE: Record<TodayKind, "neutral" | "danger" | "warning" | "info" | "gold" | "success"> = {
  inspection: "info",
  hold: "danger",
  signoff: "warning",
  ncr: "danger",
  acceptance: "gold",
  review: "warning",
  proposal: "gold",
  assignment: "info",
  punch: "warning",
};

const GROUPS: { urgency: 0 | 1 | 2; label: string; hint: string }[] = [
  { urgency: 2, label: "Needs action now", hint: "Overdue or blocking other work" },
  { urgency: 1, label: "Today", hint: "Waiting on your response" },
  { urgency: 0, label: "Routine", hint: "On your list, nothing urgent" },
];

/**
 * One list of everything you have to do, across record types, ordered by urgency — so the day starts
 * from a single place instead of visiting the ITP, NCR, sign-off and checklist pages to find out.
 * Rows that have a dashboard side panel open it in place; the rest link straight to the record.
 * Filter chips narrow by type; counts always reflect the full list.
 */
export function TodayQueue({
  title = "Today",
  description,
  items,
  emptyText = "You're all caught up.",
  className = "mt-6",
}: {
  className?: string;
  title?: string;
  description?: string;
  items: TodayItem[];
  emptyText?: string;
}) {
  const tl = useTranslate();
  const panel = useUrlPanel("panel");
  const [kind, setKind] = useState<TodayKind | "all">("all");
  // Long days stay scannable: each group shows its first few rows and expands on request.
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const kinds = [...new Set(items.map((i) => i.kind))];
  const visible = items.filter((i) => kind === "all" || i.kind === kind);

  return (
    <section className={cn("scroll-mt-24 rounded-lg border border-border bg-surface p-4 shadow-xs sm:p-5", className)} aria-labelledby="today-queue-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="today-queue-title" className="text-base font-semibold text-ink">
            {title}
            {items.length > 0 && <span className="ms-2 text-sm font-normal text-muted">{items.length} <Tx>to do</Tx></span>}
          </h2>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        {kinds.length > 1 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={tl("Filter by type")}>
            {(["all", ...kinds] as const).map((k) => {
              const count = k === "all" ? items.length : items.filter((i) => i.kind === k).length;
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => setKind(k)}
                  className={cn(
                    "min-h-9 rounded-full border px-3 text-sm font-medium [@media(pointer:coarse)]:min-h-11",
                    kind === k ? "border-brand bg-brand text-white" : "border-control-border bg-surface text-ink hover:bg-surface-subtle"
                  )}
                >
                  {kind === k && <span aria-hidden="true">✓ </span>}{k === "all" ? "All" : KIND_LABEL[k]} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className="mt-4 rounded-md bg-surface-subtle px-3 py-4 text-sm text-muted">{emptyText}</p>
      ) : (
        <div className="mt-4 space-y-4">
          {GROUPS.map((group) => {
            const all = visible.filter((i) => i.urgency === group.urgency);
            if (all.length === 0) return null;
            const LIMIT = 6;
            const open = expanded[group.urgency] || all.length <= LIMIT + 1;
            const rows = open ? all : all.slice(0, LIMIT);
            return (
              <div key={group.urgency}>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {group.label} <span className="font-normal normal-case">· {group.hint}</span>
                </h3>
                <ul className="mt-1 divide-y divide-border overflow-hidden rounded-md border border-border">
                  {rows.map((item) => {
                    const row = (
                      <>
                        <span className="flex w-full items-center gap-2 sm:w-auto sm:shrink-0">
                          <Badge tone={KIND_TONE[item.kind]}>{KIND_LABEL[item.kind]}</Badge>
                          {item.badge && (
                            <span className={cn("text-xs font-semibold sm:hidden", item.urgency === 2 ? "text-danger" : "text-muted")}>
                              {item.badge}
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1 basis-[12rem]">
                          <span className="block text-sm font-medium text-ink [overflow-wrap:anywhere] sm:truncate" title={item.title}>{item.title}</span>
                          {item.meta && <span className="block text-xs text-muted [overflow-wrap:anywhere] sm:truncate" title={item.meta}>{item.meta}</span>}
                        </span>
                        {item.badge && (
                          <span className={cn("hidden shrink-0 text-xs font-semibold sm:inline", item.urgency === 2 ? "text-danger" : "text-muted")}>
                            {item.badge}
                          </span>
                        )}
                        <span className="shrink-0 text-sm font-medium text-burgundy">{item.actionLabel ?? "Open"} →</span>
                      </>
                    );
                    const cls = "flex min-h-12 w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-start hover:bg-surface-subtle [@media(pointer:coarse)]:min-h-14";
                    return (
                      <li key={`${item.kind}-${item.id}`}>
                        {item.panel ? (
                          <button type="button" onClick={() => panel.open(item.panel!)} className={cls}>
                            {row}
                          </button>
                        ) : (
                          <Link href={item.href ?? "#"} data-guide="today-first" className={cls}>
                            {row}
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {all.length > LIMIT + 1 && (
                  <Button
                    type="button"
                    onClick={() => setExpanded((e) => ({ ...e, [group.urgency]: !open }))}
                    variant="link" className="mt-1"
                  >
                    {open ? "Show fewer" : `Show ${all.length - LIMIT} more`}
                  </Button>
                )}
              </div>
            );
          })}
          {visible.length === 0 && <p className="text-sm text-muted"><Tx>Nothing of this type.</Tx></p>}
        </div>
      )}
    </section>
  );
}
