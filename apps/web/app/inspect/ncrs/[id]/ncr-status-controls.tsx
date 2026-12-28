"use client";

import { useEffect, useRef } from "react";
import { useActionState } from "@/lib/hooks/use-action-state";
import { returnNcrForReworkAction, setNcrStatusAction, type NcrStatusState, type ReturnNcrState } from "@/lib/ncrs/actions";
import { RETURN_REASON_MIN } from "@/lib/ncrs/rules";
import { NEXT_STATUS, NEXT_STATUS_LABEL } from "../ncr-shared";
import type { NcrStatus } from "@/lib/ncrs/types";
import { Tx } from "@/components/domain/tx";
import { BlockedReason } from "@/components/domain/blocked-reason";
import { Button } from "@/components/ui/button";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

const statusInitial: NcrStatusState = { error: null };
const returnInitial: ReturnNcrState = { error: null };

/**
 * Quick status button (Start progress / Send for verification) with visible error feedback.
 * Hidden unless the viewer may work the NCR, and disabled when the CAPA prerequisite for sending
 * for verification is not yet saved (same rule the server enforces).
 */
export function NcrStatusButton({
  ncrId,
  status,
  canWork,
  capaSaved,
  evidenceCount,
  onDone,
}: {
  ncrId: string;
  status: NcrStatus;
  canWork: boolean;
  /** Root cause, corrective and preventive action are all saved on the NCR. */
  capaSaved: boolean;
  /** Photos + linked documents on the NCR. When given, sending for verification also needs at least one (same rule the server enforces). */
  evidenceCount?: number;
  onDone?: () => void;
}) {
  const [state, formAction, pending] = useActionState(setNcrStatusAction, statusInitial);
  const keepValuesSubmit1 = useKeepFormValues(state, formAction);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });
  useEffect(() => {
    if (state !== statusInitial && !state.error) doneRef.current?.();
  }, [state]);

  const next = NEXT_STATUS[status];
  if (!next || !canWork) return null;
  const sending = next === "pending_verification";
  const needsCapa = sending && !capaSaved;
  const needsEvidence = sending && evidenceCount !== undefined && evidenceCount === 0;
  const blocked = needsCapa || needsEvidence;
  const blockedHint = needsCapa && needsEvidence
    ? "Fill in root cause, corrective and preventive action and press Save progress. Then add a photo or document of the fix."
    : needsCapa
      ? "Fill in root cause, corrective and preventive action, then press Save progress."
      : "Add a photo or linked document of the fix.";

  return (
    <form onSubmit={keepValuesSubmit1} className="flex flex-col items-end gap-1">
      <input type="hidden" name="ncr_id" value={ncrId} />
      <input type="hidden" name="status" value={next} />
      <Button
        type="submit"
        data-guide="ncr-next"
        disabled={pending || blocked}
      >
        {pending ? "Working…" : NEXT_STATUS_LABEL[next]}
      </Button>
      {blocked && <BlockedReason className="max-w-xs" reason="JAGS cannot verify the fix without a written action and evidence." nextStep={blockedHint} />}
      {state.error && <p role="alert" className="max-w-xs text-end text-xs text-danger">{state.error}</p>}
    </form>
  );
}

/** Staff-only: return a pending-verification NCR to In progress with a mandatory reason. */
export function ReturnForReworkForm({ ncrId, onDone }: { ncrId: string; onDone?: () => void }) {
  const [state, formAction, pending] = useActionState(returnNcrForReworkAction, returnInitial);
  const keepValuesSubmit2 = useKeepFormValues(state, formAction);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });
  useEffect(() => {
    if (state.done) doneRef.current?.();
  }, [state]);

  return (
    <form onSubmit={keepValuesSubmit2} className="mt-4 space-y-2 border-t border-border pt-4">
      <input type="hidden" name="ncr_id" value={ncrId} />
      <label htmlFor={`return_reason_${ncrId}`} className="block text-sm font-medium text-ink">
        <Tx>Return for rework</Tx>
      </label>
      <textarea
        id={`return_reason_${ncrId}`}
        name="reason"
        rows={2}
        required
        minLength={RETURN_REASON_MIN}
        placeholder={`What must be fixed before verification (at least ${RETURN_REASON_MIN} characters)`}
        className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-burgundy"
      />
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <Button
        type="submit"
        disabled={pending}
        variant="outline"
      >
        {pending ? "Returning…" : "Return for rework"}
      </Button>
    </form>
  );
}
