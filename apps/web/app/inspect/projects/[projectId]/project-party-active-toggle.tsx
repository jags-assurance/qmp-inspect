"use client";

import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { useActionState } from "@/lib/hooks/use-action-state";
import {
  deactivateProjectPartyAction,
  reactivateProjectPartyAction,
  type ProjectPartyActiveState,
} from "@/lib/projects/actions";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

const initialState: ProjectPartyActiveState = { error: null };

/**
 * Single-party activate/reactivate control — kept alongside the bulk "deactivate/reactivate all"
 * action (deactivate-all-parties-control.tsx) so an admin can still add/reactivate one person without
 * reactivating everyone else on the project.
 */
export function ProjectPartyActiveToggle({
  projectId,
  projectPartyId,
  isActive,
}: {
  projectId: string;
  projectPartyId: string;
  isActive: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    isActive ? deactivateProjectPartyAction : reactivateProjectPartyAction,
    initialState
  );
  const keepValuesSubmit = useKeepFormValues(state, formAction);

  if (isActive)
    return (
      <form onSubmit={keepValuesSubmit} className="inline-flex items-center gap-1.5">
        <input type="hidden" name="project_id" value={projectId} />
        <input type="hidden" name="project_party_id" value={projectPartyId} />
        <ConfirmSubmit ask={{ title: "Deactivate this party?", message: "Its people can no longer open this project until you reactivate it. Their records stay.", confirmLabel: "Deactivate" }} disabled={pending} variant="link-danger">
          {pending ? "Saving…" : "Deactivate"}
        </ConfirmSubmit>
        {state.error && <span className="text-danger">{state.error}</span>}
      </form>
    );

  return (
    <form onSubmit={keepValuesSubmit} className="inline-flex items-center gap-1.5">
      <input type="hidden" name="project_id" value={projectId} />
      <input type="hidden" name="project_party_id" value={projectPartyId} />
      <button
        type="submit"
        disabled={pending}
        className="text-burgundy hover:underline disabled:opacity-50"
      >
        {pending ? "Saving…" : "Reactivate"}
      </button>
      {state.error && <span className="text-danger">{state.error}</span>}
    </form>
  );
}
