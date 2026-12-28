"use client";

import type { ComponentProps } from "react";
import { Button } from "./button";
import { useConfirm, type ConfirmOptions } from "./confirm-dialog";

/** A submit button that asks "are you sure?" before its form is sent. */
export function ConfirmSubmit({ ask, ...button }: Omit<ComponentProps<typeof Button>, "type" | "onClick"> & { ask: ConfirmOptions }) {
  const { askThenSubmit, dialog } = useConfirm();
  return (
    <>
      {dialog}
      <Button type="submit" onClick={askThenSubmit({ destructive: true, ...ask })} {...button} />
    </>
  );
}
