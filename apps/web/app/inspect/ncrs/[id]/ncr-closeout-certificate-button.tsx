"use client";
import { renderingLabel, jobStatusText } from "@/lib/reports/pdf-job-labels";

import { useEffect } from "react";
import { useActionState } from "@/lib/hooks/use-action-state";
import {
  requestNcrCloseoutCertificateAction,
  getLatestNcrCloseoutCertificate,
  type RequestNcrCloseoutCertificateState,
  type NcrCloseoutCertificateStatus,
} from "@/lib/reports/actions";
import { usePdfPolling } from "@/lib/reports/use-pdf-polling";
import { Tx } from "@/components/domain/tx";
import { Button, buttonVariants } from "@/components/ui/button";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

const initialState: RequestNcrCloseoutCertificateState = { error: null };

const STATUS_LABEL: Record<NcrCloseoutCertificateStatus["status"], string> = {
  pending: "Queued…",
  processing: "Rendering…",
  completed: "Ready",
  failed: "Failed",
};

/**
 * R83. Same trigger/poll/View+Download pattern as IrnPdfButton/NcrPdfButton — see
 * lib/reports/use-pdf-polling.ts. Only rendered on the detail page once the NCR is closed
 * (requestNcrCloseoutCertificateAction refuses to queue otherwise anyway).
 */
export function NcrCloseoutCertificateButton({ ncrId, latest }: { ncrId: string; latest: NcrCloseoutCertificateStatus | null }) {
  const [state, formAction, pending] = useActionState(requestNcrCloseoutCertificateAction, initialState);
  const keepValuesSubmit = useKeepFormValues(state, formAction);
  const { liveStatus, polling, timedOut, beginGenerate, startPolling } = usePdfPolling(latest, getLatestNcrCloseoutCertificate, ncrId);

  useEffect(() => {
    if (state.success) startPolling();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- startPolling is stable; only re-fire on a new success
  }, [state.success]);

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        {liveStatus?.status === "completed" && liveStatus.pdfUrl && (
          <a
            href={liveStatus.pdfUrl}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Tx>View certificate →</Tx>
          </a>
        )}
        {liveStatus?.status === "completed" && liveStatus.downloadUrl && (
          <a
            href={liveStatus.downloadUrl}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Tx>Download ↓</Tx>
          </a>
        )}
        <form onSubmit={keepValuesSubmit}>
          <input type="hidden" name="ncr_id" value={ncrId} />
          <Button
            type="submit"
            onClick={beginGenerate}
            disabled={pending || polling}
            variant="outline" size="sm"
          >
            {pending ? "Queuing…" : polling ? renderingLabel(liveStatus) : liveStatus ? "Regenerate certificate" : "Generate close-out certificate"}
          </Button>
        </form>
      </div>
      {state.error && <p role="alert" className="text-xs text-danger">{state.error}</p>}
      {polling && <p className="text-xs text-muted"><Tx>Rendering — the links above will appear automatically when ready…</Tx></p>}
      {timedOut && (
        <p className="text-xs text-danger">
          <Tx>Still rendering after 2 minutes — try again shortly, or reload this page to check whether it finished anyway.</Tx>
        </p>
      )}
      {!polling && !state.error && liveStatus && liveStatus.status !== "completed" && (
        <p className="text-xs text-muted">
          {jobStatusText(liveStatus)}

        </p>
      )}
    </div>
  );
}
