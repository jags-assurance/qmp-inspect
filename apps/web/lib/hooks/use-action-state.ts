"use client";

import { useActionState as useReactActionState, useEffect, useRef } from "react";
import { FORM_SAVED_EVENT } from "./use-keep-form-values";
import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";

const NO_CONNECTION = "No connection. Nothing was lost: check your internet, then press the button again.";
const NO_ANSWER = "We could not confirm that this was saved. Refresh the page to check, then try again.";
const NEW_VERSION = "The app was updated while this page was open. Copy anything you typed, refresh the page and try again.";

/** True when a result says only "it worked": no error, no text or data the form shows itself, and not a cancelled question. */
export function isPlainSuccess(result: unknown, previous: unknown): boolean {
  if (!result || typeof result !== "object" || result === previous || "cancelled" in result) return false;
  return Object.values(result).every((v) => v === null || v === undefined || typeof v === "boolean" || (typeof v === "object" && Object.keys(v).length === 0));
}

/** What to say when an action did not answer at all (dropped connection, server fault). */
export function failedActionMessage(err: unknown): string {
  if (unstable_isUnrecognizedActionError(err)) return NEW_VERSION;
  return typeof navigator !== "undefined" && navigator.onLine === false ? NO_CONNECTION : NO_ANSWER;
}

/**
 * React's useActionState, except that an action which throws shows its message in the form. React's own version
 * replaces the whole page with the error screen, and everything typed is lost. Redirects still work as usual.
 */
export function useActionState<State extends { error?: string | null }, Payload>(
  action: (state: Awaited<State>, payload: Payload) => State | Promise<State>,
  initialState: Awaited<State>
): [state: Awaited<State>, dispatch: (payload: Payload) => void, isPending: boolean] {
  // A save can replace the form that sent it (its card moves to another list, or its settings changed), and the
  // form's own success message goes with it. Say "Saved" then, so a save never passes in silence.
  const messageShownAt = useRef(0);
  useEffect(
    () => () => {
      if (Date.now() - messageShownAt.current < 2000) window.dispatchEvent(new Event(FORM_SAVED_EVENT));
    },
    []
  );
  return useReactActionState<State, Payload>(async (previous, payload) => {
    try {
      const result = await action(previous, payload);
      const plain = isPlainSuccess(result, previous);
      if (plain) window.dispatchEvent(new Event(FORM_SAVED_EVENT));
      messageShownAt.current = !plain && result && !result.error && result !== previous && !("cancelled" in result) ? Date.now() : 0;
      return result;
    } catch (err) {
      unstable_rethrow(err);
      console.error("[form] action failed:", err);
      return { ...initialState, error: failedActionMessage(err) };
    }
  }, initialState);
}
