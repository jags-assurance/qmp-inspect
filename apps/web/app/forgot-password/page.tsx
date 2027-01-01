"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useActionState } from "@/lib/hooks/use-action-state";
import {
  requestPasswordResetAction,
  verifyResetCodeAction,
  type RequestPasswordResetState,
  type VerifyResetCodeState,
} from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { FormField } from "@/components/ui/form-field";
import { Tx } from "@/components/domain/tx";
import { AuthShell } from "@/components/domain/auth-shell";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

const initialRequest: RequestPasswordResetState = { error: null, sent: false };
const initialVerify: VerifyResetCodeState = { error: null };
const INPUT =
  "mt-1 min-h-11 w-full rounded-md border border-control-border bg-surface px-3 py-2 text-base outline-none focus:border-burgundy focus:ring-2 focus:ring-burgundy/30 sm:text-sm";
const TEXT_BUTTON = "inline-flex min-h-11 items-center text-sm font-medium text-burgundy hover:underline";

/** Step 1 emails a one-time code, step 2 checks it; the new password is then set on /reset-password. */
export default function ForgotPasswordPage() {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [requested, setRequested] = useState(false);
  const [request, requestAction, requesting] = useActionState(async (prev: RequestPasswordResetState, form: FormData) => {
    const next = await requestPasswordResetAction(prev, form);
    if (next.sent) {
      setRequested(true);
      setStep("code");
    }
    return next;
  }, initialRequest);
  const [verify, verifyAction, verifying] = useActionState(verifyResetCodeAction, initialVerify);
  const keepRequest = useKeepFormValues(request, requestAction);
  const keepVerify = useKeepFormValues(verify, verifyAction);

  const codeHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (step === "code") codeHeading.current?.focus();
  }, [step]);

  const emailField = (
    <FormField required label="Email" id="email">
      <input name="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />
    </FormField>
  );

  return (
    <AuthShell>
      {step === "code" ? (
        <>
          <div role="status" aria-live="polite">
            <h1 ref={codeHeading} tabIndex={-1} className="text-2xl font-semibold text-ink outline-none">
              {requested ? <Tx>Check your email</Tx> : <Tx>Enter your code</Tx>}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {requested ? (
                <Tx>If an account exists for that address, we&apos;ve sent it a code. Enter it here. It works once and for a short time.</Tx>
              ) : (
                <Tx>Enter your email and the newest code we sent you.</Tx>
              )}
            </p>
          </div>
          <form key="code" method="post" onSubmit={keepVerify} className="mt-8 space-y-4">
            {emailField}
            <FormField required label="Code" id="reset-code">
              <input
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={14}
                aria-invalid={verify.error ? true : undefined}
                className={`${INPUT} min-h-12 text-center text-xl tracking-widest aria-[invalid=true]:border-danger sm:text-xl`}
              />
            </FormField>
            <FormMessage error={verify.error} />
            <Button type="submit" size="lg" disabled={verifying} className="w-full">
              {verifying ? "Checking…" : "Continue"}
            </Button>
          </form>
          <div className="mt-2 flex flex-wrap justify-between gap-x-4">
            <button type="button" className={TEXT_BUTTON} onClick={() => setStep("email")}>
              <Tx>No email? Check spam, or send a new code</Tx>
            </button>
            <Link href="/login" className={TEXT_BUTTON}>
              <Tx>← Back to sign in</Tx>
            </Link>
          </div>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-semibold text-ink"><Tx>Forgot password?</Tx></h1>
          <p className="mt-1 text-sm text-muted">
            <Tx>Enter your account email and we&apos;ll send you a code to set a new password.</Tx>
          </p>
          <form key="email" method="post" onSubmit={keepRequest} className="mt-8 space-y-4">
            {emailField}
            <FormMessage error={request.error} />
            <Button type="submit" size="lg" disabled={requesting} className="w-full">
              {requesting ? "Sending…" : "Send code"}
            </Button>
          </form>
          <div className="mt-2 flex flex-wrap justify-between gap-x-4">
            <button type="button" className={TEXT_BUTTON} onClick={() => { setRequested(false); setStep("code"); }}>
              <Tx>I already have a code</Tx>
            </button>
            <Link href="/login" className={TEXT_BUTTON}>
              <Tx>← Back to sign in</Tx>
            </Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}
