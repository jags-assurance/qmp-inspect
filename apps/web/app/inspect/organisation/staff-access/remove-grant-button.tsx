"use client";

import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { useActionState } from "@/lib/hooks/use-action-state";
import { removeStaffGrantAction, type StaffAccessState } from "@/lib/staff-access/actions";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

const initialState: StaffAccessState = { error: null };

export function RemoveGrantButton({ grantId }: { grantId: string }) {
  const [state, formAction, pending] = useActionState(removeStaffGrantAction, initialState);
  const keepValuesSubmit = useKeepFormValues(state, formAction);

  return (
    <form onSubmit={keepValuesSubmit} className="inline">
      <input type="hidden" name="grant_id" value={grantId} />
      <ConfirmSubmit
        ask={{ title: "Remove this access?", message: "The person can no longer open what this access gave them. You can give it again later.", confirmLabel: "Remove" }}
        disabled={pending}
        variant="link-danger" size="sm"
      >
        {pending ? "Removing…" : "Remove"}
      </ConfirmSubmit>
      {state.error && <span className="ms-2 text-xs text-danger">{state.error}</span>}
    </form>
  );
}
