"use client";

import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { useActionState } from "@/lib/hooks/use-action-state";
import { updateInterventionLevelAction, deleteInterventionLevelAction, type InterventionLevelState } from "@/lib/intervention-levels/actions";
import type { InterventionLevelTypeRow } from "@/lib/intervention-levels/types";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Tx } from "@/components/domain/tx";
import { useTranslate } from "@/lib/i18n/locale-context";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

const initialState: InterventionLevelState = { error: null };

/** One editable row: rename the label, reorder (sort_order), mark blocking or not, and set a
 *  default notice-period. The `code` itself is shown but not editable here — see doc comment on
 *  updateInterventionLevelAction for why. Delete is a separate form using the plain-action variant
 *  (no client-side pending state needed for a single destructive click, mirrors
 *  remove-grant-button.tsx's pattern elsewhere in this app), and surfaces the DB's "still in use"
 *  guard as a plain error instead of letting a raw exception bubble up.
 */
export function LevelRowForm({ level }: { level: InterventionLevelTypeRow }) {
  const tl = useTranslate();
  const [state, formAction, pending] = useActionState(updateInterventionLevelAction, initialState);
  const keepValuesSubmit = useKeepFormValues(state, formAction);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteInterventionLevelAction, initialState);
  const keepValuesSubmit1 = useKeepFormValues(deleteState, deleteAction);

  return (
    <div className="py-3">
      <form onSubmit={keepValuesSubmit} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3 lg:grid-cols-[60px_1fr_90px_90px_110px_auto]">
        <input type="hidden" name="id" value={level.id} />
        <div>
          <span className="block text-sm font-medium text-ink"><Tx>Code</Tx></span>
          <span className="doc-id mt-1 block text-sm font-semibold text-ink">{level.code}</span>
        </div>
        <div>
          <FormField required label="Label">
            <input
            name="label"
            required
            defaultValue={level.label}
            className="mt-1 w-full rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
          />
          </FormField>
        </div>
        <div>
          <FormField label="Order">
            <input
            name="sort_order"
            type="number"
            defaultValue={level.sort_order}
            className="mt-1 w-full rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
          />
          </FormField>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="is_blocking" defaultChecked={level.is_blocking} />
          <Tx>Blocking</Tx>
        </label>
        <div>
          <FormField label="Notice hrs">
            <input aria-label={tl("none")}
            name="default_notice_hours"
            type="number"
            min={0}
            defaultValue={level.default_notice_hours ?? ""}
            placeholder={tl("none")}
            className="mt-1 w-full rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
          />
          </FormField>
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </form>
      {state.error && <p role="alert" className="mt-1 text-sm text-danger">{state.error}</p>}

      <form onSubmit={keepValuesSubmit1} className="mt-1.5">
        <input type="hidden" name="id" value={level.id} />
        <ConfirmSubmit
          ask={{ title: "Remove this sign-off level?", message: "It can no longer be chosen on new activities. A level still in use cannot be removed.", confirmLabel: "Remove level" }}
          disabled={deletePending}
          variant="link-danger" size="sm"
        >
          {deletePending ? "Removing…" : "Remove level"}
        </ConfirmSubmit>
      </form>
      {deleteState.error && <p role="alert" className="mt-1 text-sm text-danger">{deleteState.error}</p>}
    </div>
  );
}
