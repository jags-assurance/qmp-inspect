"use client";

import { startTransition, useState, type FormEvent } from "react";
import { compressFormPhotos } from "@/lib/media/compress-form-photos";
import { announceFormSettled } from "@/lib/hooks/use-keep-form-values";

/**
 * Submit handler for forms that send photos: shrinks them in the browser, then runs the action. A photo that is too
 * large only shows a message: the typed text and chosen files stay. `preparing` is true while photos are being shrunk,
 * so the button can be switched off and a second press cannot send twice.
 */
export function usePhotoSubmit(options: {
  /** Names of the photo fields in the form. */
  fields: (formData: FormData) => string[];
  formAction: (formData: FormData) => void;
  /** From useRestoreOnError. */
  capture: (form: HTMLFormElement) => void;
  /** Extra check once the photos are ready: a message stops the submit. */
  check?: (formData: FormData) => string | null;
}) {
  const [preparing, setPreparing] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preparing) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    setPreparing(true);
    setPhotoError(null);
    let message: string | null;
    try {
      message = (await compressFormPhotos(formData, options.fields(formData))) ?? options.check?.(formData) ?? null;
    } catch {
      message = "A photo could not be read. Remove it, choose it again and retry.";
    }
    setPreparing(false);
    if (message) {
      setPhotoError(message);
      announceFormSettled(form, false);
      return;
    }
    options.capture(form);
    startTransition(() => options.formAction(formData));
  }

  return { onSubmit, preparing, photoError };
}
