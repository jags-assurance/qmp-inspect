"use client";

import { useRestoreOnError } from "@/lib/hooks/use-keep-form-values";
import { useRef, useState } from "react";
import { useActionState } from "@/lib/hooks/use-action-state";
import { enqueueOutboxItem } from "@/lib/offline/db";
import { notifyOutboxChanged } from "@/lib/offline/sync-client";
import { addMeasurementAction, type AddMeasurementState } from "@/lib/standalone/actions";
import { FormField } from "@/components/ui/form-field";
import { Tx } from "@/components/domain/tx";
import { MoreDetails } from "@/components/domain/more-details";
import { Button } from "@/components/ui/button";

const initialState: AddMeasurementState = { error: null };

export function AddMeasurementForm({ assignmentId }: { assignmentId: string }) {
  const [state, formAction, pending] = useActionState(addMeasurementAction, initialState);
  const captureForm = useRestoreOnError(state);
  const [queued, setQueued] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // Offline: keep the reading on this device and send it when the connection returns.
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    captureForm(e.currentTarget);
    setQueued(false);
    if (navigator.onLine) return;
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const fields: Record<string, string> = { kind: "standalone_measurement" };
    for (const [k, v] of form.entries()) if (typeof v === "string" && !k.startsWith("$ACTION")) fields[k] = v;
    if (!fields.description?.trim()) return;
    await enqueueOutboxItem({ kind: "standalone_measurement", fields });
    notifyOutboxChanged();
    formRef.current?.reset();
    setQueued(true);
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} action={formAction} className="flex flex-wrap items-end gap-2 border-t border-border bg-off-white px-4 py-3">
      <input type="hidden" name="assignment_id" value={assignmentId} />

      <div className="min-w-48 flex-1">
        <FormField label="Description">
          <input
          name="description"
          required
          className="mt-1 w-full rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
        />
        </FormField>
      </div>
      <div>
        <FormField label="Actual">
          <input
          name="actual_value"
          className="mt-1 w-24 rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
        />
        </FormField>
      </div>
      <div>
        <FormField label="Result">
          <select
          name="result"
          defaultValue=""
          className="mt-1 rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
        >
          <option value="">—</option>
          <option value="pass"><Tx>Pass</Tx></option>
          <option value="fail"><Tx>Fail</Tx></option>
        </select>
        </FormField>
      </div>
      <Button
        type="submit"
        disabled={pending}
        variant="outline" size="sm"
      >
        {pending ? "Adding…" : "+ Add measurement"}
      </Button>
      <MoreDetails label="More fields (nominal, tolerance, unit)" bare className="w-full">
        <div className="flex flex-wrap items-end gap-2">
      <div>
        <FormField label="Nominal">
          <input
          name="nominal_value"
          className="mt-1 w-24 rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
        />
        </FormField>
      </div>
      <div>
        <FormField label="Tolerance">
          <input
          name="tolerance"
          className="mt-1 w-24 rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
        />
        </FormField>
      </div>
      <div>
        <FormField label="Unit">
          <input
          name="unit"
          className="mt-1 w-20 rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
        />
        </FormField>
      </div>
        </div>
      </MoreDetails>
      {queued && <p className="w-full text-sm text-muted"><Tx>Saved on this device — it will be sent when you&apos;re back online.</Tx></p>}
      {state.error && <p role="alert" className="w-full text-sm text-danger">{state.error}</p>}
    </form>
  );
}
