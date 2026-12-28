"use client";

import { useActionState } from "@/lib/hooks/use-action-state";
import { gradeObservationToNcrAction, type GradeNcrState } from "@/lib/ncrs/actions";
import { Button } from "@/components/ui/button";
import { Tx } from "@/components/domain/tx";
import { useTranslate } from "@/lib/i18n/locale-context";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

export function GradeObservation({ ncrId }: { ncrId: string }) {
  const tl = useTranslate();
  const [state, action, pending] = useActionState(gradeObservationToNcrAction, { error: null } as GradeNcrState);
  const keepValuesSubmit_action = useKeepFormValues(state, action);
  return (
    <form id="grade" onSubmit={keepValuesSubmit_action} className="space-y-2">
      <input type="hidden" name="ncr_id" value={ncrId} />
      <p className="text-sm text-muted">
        <Tx>Escalate this observation to a formal NCR. It gets a new due date by severity and moves to the NCR Register.</Tx>
      </p>
      <select
        name="severity"
        required
        defaultValue="major_ncr"
        className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
      >
        <option value="major_ncr"><Tx>NCR (serious problem, due in 7 days)</Tx></option>
      </select>
      <textarea aria-label={tl("Reason for grading up (required)")}
        name="reason"
        required
        rows={2}
        placeholder={tl("Reason for grading up (required)")}
        className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
      />
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
      {state.done && <p className="text-sm text-success"><Tx>Graded to NCR.</Tx></p>}
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Grading..." : "Grade to NCR"}
      </Button>
    </form>
  );
}
