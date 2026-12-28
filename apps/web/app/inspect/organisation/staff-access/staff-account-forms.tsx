"use client";

import { useState } from "react";
import { useActionState } from "@/lib/hooks/use-action-state";
import {
  changeStaffRoleAction,
  createStaffAccountAction,
  type CreateStaffState,
  type StaffRoleState,
} from "@/lib/staff-access/accounts";
import { FormField } from "@/components/ui/form-field";
import { FormMessage } from "@/components/ui/form-message";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Tx } from "@/components/domain/tx";
import { formatDateTime } from "@/lib/dates/format";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

const field = "mt-1 min-h-11 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-burgundy";
const createInitial: CreateStaffState = { error: null, tempPassword: null, email: null, expiresAt: null, emailStatus: null };
const roleInitial: StaffRoleState = { error: null, message: null };

/** Creates a staff login. The temporary password is shown once, here, and kept in memory only. */
export function CreateStaffForm() {
  const [state, formAction, pending] = useActionState(createStaffAccountAction, createInitial);
  const onSubmit = useKeepFormValues(state, formAction);
  const [shared, setShared] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const password = state.tempPassword;

  return (
    <div className="rounded-lg border border-border bg-surface p-4 shadow-xs sm:p-5">
      <h3 className="text-sm font-semibold text-ink"><Tx>Add a staff account</Tx></h3>
      <p className="mt-1 text-xs text-muted">
        <Tx>Creates the login. The new person sees no client data until you give them access below.</Tx>
      </p>
      <form method="post" onSubmit={onSubmit} className="mt-3 grid gap-3 sm:grid-cols-2">
        <FormField required label="Full name">
          <input name="full_name" required maxLength={120} autoComplete="off" className={field} />
        </FormField>
        <FormField required label="Email">
          <input name="email" type="email" required autoComplete="off" className={field} />
        </FormField>
        <FormField required label="Role">
          <select name="staff_role" required defaultValue="inspector" className={field}>
            <option value="inspector"><Tx>Field Engineer</Tx></option>
            <option value="admin"><Tx>Admin (full control)</Tx></option>
          </select>
        </FormField>
        <div className="flex items-end">
          <Button type="submit" disabled={pending}>
            {pending ? <Tx>Creating…</Tx> : <Tx>Create account</Tx>}
          </Button>
        </div>
      </form>
      <FormMessage error={state.error} success={null} className="mt-3" />
      {password && shared !== password && (
        <div role="status" className="mt-3 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-xs">
          <p className="font-medium text-ink"><Tx>Account created for</Tx> {state.email}</p>
          <p className="mt-0.5 text-muted">
            {state.emailStatus === "sent" ? (
              <Tx>Email sent: a sign-in link was emailed (the password is not in the email).</Tx>
            ) : state.emailStatus === "failed" ? (
              <Tx>Email could not be sent. Share the sign-in link manually.</Tx>
            ) : (
              <Tx>Email not configured - share the sign-in link manually.</Tx>
            )}
          </p>
          <p className="mt-0.5 text-muted">
            <Tx>Temporary password, shown once. Copy it now and share it directly; they must change it on first sign-in.</Tx>
            {state.expiresAt && <> <Tx>It stops working on</Tx> {formatDateTime(state.expiresAt, "UTC")} UTC.</>}
          </p>
          <p className="mt-1 select-all break-all rounded bg-off-white px-2 py-1 font-mono text-ink">{password}</p>
          <div className="mt-1 flex gap-3">
            <Button
              type="button"
              variant="link"
              onClick={() => navigator.clipboard.writeText(password).then(() => setCopied(password), () => setCopied(null))}
            >
              {copied === password ? <Tx>Copied</Tx> : <Tx>Copy</Tx>}
            </Button>
            <Button type="button" variant="link" onClick={() => setShared(password)}>
              <Tx>I have shared it</Tx>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Switches one staff account between Admin and Field Engineer. */
export function ChangeRoleButton({ userId, name, isAdmin }: { userId: string; name: string; isAdmin: boolean }) {
  const [state, formAction, pending] = useActionState(changeStaffRoleAction, roleInitial);
  const onSubmit = useKeepFormValues(state, formAction);
  const { askThenSubmit, dialog } = useConfirm();
  return (
    <form onSubmit={onSubmit} className="flex flex-col items-end gap-1">
      {dialog}
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="staff_role" value={isAdmin ? "inspector" : "admin"} />
      <Button
        type="submit"
        variant="link"
        size="sm"
        disabled={pending}
        onClick={askThenSubmit({
          title: isAdmin ? `Make ${name} a Field Engineer?` : `Make ${name} an Admin?`,
          message: isAdmin
            ? "They lose admin screens such as staff access, plans and settings."
            : "They get full control: staff access, plans, settings and closing NCRs.",
          confirmLabel: isAdmin ? "Make Field Engineer" : "Make Admin",
          destructive: isAdmin,
        })}
      >
        {pending ? <Tx>Working…</Tx> : isAdmin ? <Tx>Make Field Engineer</Tx> : <Tx>Make Admin</Tx>}
      </Button>
      <FormMessage error={state.error} success={state.message} className="max-w-xs text-end" />
    </form>
  );
}
