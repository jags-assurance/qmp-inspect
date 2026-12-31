"use client";

import { useState } from "react";
import { AssignActivityForm } from "@/app/inspect/checklists/[templateId]/assign-activity-form";
import { Tx } from "@/components/domain/tx";
import { Button } from "@/components/ui/button";
import { SidePanel } from "@/components/ui/side-panel";
import { useActionState } from "@/lib/hooks/use-action-state";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";
import { useTranslate } from "@/lib/i18n/locale-context";
import { changePlannedDateAction, loadPlanPeopleAction, type PlanDateState } from "@/lib/planner/actions";

const initial: PlanDateState = { error: null };
const field = "mt-1 min-h-11 w-full rounded-md border border-control-border bg-surface px-3 py-2 text-sm font-normal text-ink";

function DateForm({ itemId, plannedDate, today }: { itemId: string; plannedDate: string | null; today?: string }) {
  const [state, action, pending] = useActionState(changePlannedDateAction, initial);
  const submit = useKeepFormValues(state, action, { edit: true });
  return (
    <form onSubmit={submit} className="space-y-3">
      <input type="hidden" name="itp_item_id" value={itemId} />
      <input type="hidden" name="previous_date" value={plannedDate ?? ""} />
      <label className="block text-sm font-medium text-ink">
        <Tx>Planned date</Tx>
        <input type="date" name="new_planned_date" min={today} max="9999-12-31" defaultValue={plannedDate ?? ""} className={field} />
      </label>
      {plannedDate && (
        <label className="block text-sm font-medium text-ink">
          <Tx>Why is it changing?</Tx>
          <input name="date_reason" required minLength={3} maxLength={300} className={field} />
        </label>
      )}
      <p className="text-xs text-muted"><Tx>The ITP keeps its revision and approval. The history keeps the old date and the reason.</Tx></p>
      <Button type="submit" disabled={pending}><Tx>{pending ? "Saving…" : "Save the date"}</Tx></Button>
      {state.error && <p role="alert" className="text-sm text-danger"><Tx>{state.error}</Tx></p>}
      {state.message && !state.error && <p role="status" className="text-sm font-medium text-success">✓ {state.message}</p>}
    </form>
  );
}

/** "Plan" button of one activity: move its date and, with `person`, choose who does it. */
export function PlanEditor({
  itemId,
  activity,
  plannedDate,
  today,
  person,
  label = "Change date",
}: {
  itemId: string;
  activity: string;
  plannedDate: string | null;
  today?: string;
  /** Shows "Assigned to" as well. */
  person?: { templateId: string; assigneeId: string | null };
  label?: string;
}) {
  const tl = useTranslate();
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<{ id: string; name: string }[] | "failed" | null>(null);

  function show() {
    setOpen(true);
    if (person && (people === null || people === "failed")) {
      setPeople(null);
      loadPlanPeopleAction(itemId).then(setPeople, () => setPeople("failed"));
    }
  }

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={show} aria-label={`${tl(label)}: ${activity}`}><Tx>{label}</Tx></Button>
      <SidePanel open={open} onClose={() => setOpen(false)} title={tl(label)} description={activity}>
        <div className="mt-4 space-y-6">
          <DateForm key={plannedDate ?? "none"} itemId={itemId} plannedDate={plannedDate} today={today} />
          {person && (
            <div className="border-t border-border pt-4">
              <h3 className="text-sm font-semibold text-ink"><Tx>Who does it?</Tx></h3>
              {people === null ? (
                <p className="mt-2 text-sm text-muted"><Tx>Loading the names…</Tx></p>
              ) : people === "failed" ? (
                <p role="alert" className="mt-2 text-sm text-danger"><Tx>The names could not be loaded. Close this and open it again.</Tx></p>
              ) : (
                <AssignActivityForm itpItemId={itemId} templateId={person.templateId} currentAssigneeId={person.assigneeId} options={people} />
              )}
            </div>
          )}
        </div>
      </SidePanel>
    </>
  );
}
