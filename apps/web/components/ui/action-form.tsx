"use client";

import { useEffect, type ComponentProps, type FormEvent } from "react";
import { useActionState } from "@/lib/hooks/use-action-state";
import { FORM_SAVED_EVENT } from "@/lib/hooks/use-keep-form-values";
import { useConfirm, type ConfirmOptions } from "./confirm-dialog";

export interface ActionResult {
  error: string | null;
  message?: string;
}

/**
 * A one-button form (Remove, Unlink, Move, Notify) that always answers: the server's reason when it is refused, its
 * message or a "Saved" note when it worked. The button cannot be pressed twice.
 */
export function ActionForm({
  action,
  confirm,
  onSubmit,
  children,
  ...form
}: Omit<ComponentProps<"form">, "action"> & {
  action: (formData: FormData) => Promise<ActionResult>;
  /** Ask this first. */
  confirm?: ConfirmOptions;
}) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>((_previous, formData) => action(formData), INITIAL);
  const { gateSubmit, dialog } = useConfirm();
  useEffect(() => {
    if (state !== INITIAL && !state.error && !state.message) window.dispatchEvent(new Event(FORM_SAVED_EVENT));
  }, [state]);
  const gate = confirm ? gateSubmit(confirm) : null;
  return (
    <>
      {dialog}
      <form
        {...form}
        action={formAction}
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          gate?.(e);
          onSubmit?.(e as Parameters<NonNullable<typeof onSubmit>>[0]);
        }}
      >
        <fieldset disabled={pending} className="contents">
          {children}
        </fieldset>
        {state.error && <p role="alert" className="mt-1 text-xs text-danger">{state.error}</p>}
        {state.message && <p role="status" className="mt-1 text-xs text-success">{state.message}</p>}
      </form>
    </>
  );
}

const INITIAL: ActionResult = { error: null };
