"use client";

import { useState } from "react";
import { useActionState } from "@/lib/hooks/use-action-state";
import { ChecklistReviewAck } from "@/components/domain/checklist-review-ack";
import { acceptItpAction, type AcceptItpState } from "@/lib/itps/actions";
import { Button } from "@/components/ui/button";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

const initialState: AcceptItpState = { error: null };

/**
 * Real bug found live: the previous plain `<form action={acceptItpAction}>` (a bare server action
 * with no useActionState) had nowhere to show an error even after acceptItpAction was fixed to
 * return one — clicking "Accept ITP" while it was rejected server-side just silently did nothing.
 * Same fix pattern as AdvanceStatusForm's own doc comment for advanceItpStatusAction.
 */
export function AcceptItpForm({ itpId, requiresChecklistReview = false }: { itpId: string; requiresChecklistReview?: boolean }) {
  const [state, formAction, pending] = useActionState(acceptItpAction, initialState);
  const keepValuesSubmit = useKeepFormValues(state, formAction);
  const [reviewed, setReviewed] = useState(false);

  return (
    <form onSubmit={keepValuesSubmit}>
      <input type="hidden" name="itp_id" value={itpId} />
      {requiresChecklistReview && <ChecklistReviewAck checked={reviewed} onChange={setReviewed} />}
      <Button
        type="submit"
        data-guide="itp-accept"
        disabled={pending || (requiresChecklistReview && !reviewed)}
      >
        {pending ? "Accepting…" : "Accept ITP"}
      </Button>
      {state.error && <p role="alert" className="mt-1 max-w-xs text-xs text-danger">{state.error}</p>}
    </form>
  );
}
