"use client";

import { ProjectScopeSelect } from "@/components/domain/project-scope-select";
import { useEffect, useState } from "react";
import { useActionState } from "@/lib/hooks/use-action-state";
import {
  generateMonthlyReportPackAction,
  generateReportPackSummaryAction,
  listMonthlyReportPacks,
  type GenerateMonthlyReportPackState,
  type GenerateReportSummaryState,
  type ReportPackListItem,
} from "@/lib/reports/actions";
import { useReportPackListPolling } from "@/lib/reports/use-report-pack-polling";
import { REPORT_PACK_STATUS_LABEL } from "@/lib/reports/status-labels";
import { renderingLabel, jobStatusText } from "@/lib/reports/pdf-job-labels";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/ui/responsive-table";
import { Tx } from "@/components/domain/tx";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

const initialState: GenerateMonthlyReportPackState = { error: null };
const summaryInitialState: GenerateReportSummaryState = { error: null, summary: null };

const MONTH_OPTIONS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
].map((label, i) => ({ label, value: i + 1 }));
const MONTH_NAMES = MONTH_OPTIONS.map((m) => m.label);

/**
 * Previously: the "Generate monthly report pack" button told the admin to "refresh this page to
 * see it appear below once it completes" — a literal manual-reload requirement, the same bug family
 * as the four PDF buttons fixed earlier (see lib/reports/use-pdf-polling.ts's doc comment). This
 * owns both the queue form and the generated-packs table so a successful queue can start polling
 * listMonthlyReportPacks (via the shared list-polling hook) until the new pack's row updates itself
 * with real View + Download links.
 */
export function MonthlyReportPackForm({
  organizationId,
  initialPacks,
  aiConfigured,
  projects = [],
}: {
  organizationId: string;
  projects?: { id: string; name: string }[];
  initialPacks: ReportPackListItem[];
  /** R111: honest "AI not configured" gate (R43's pattern) for the AI executive-summary button
   *  below — see isAiConfigured() in lib/ai/gate.ts. */
  aiConfigured?: boolean;
}) {
  const [state, formAction, pending] = useActionState(generateMonthlyReportPackAction, initialState);
  const keepValuesSubmit = useKeepFormValues(state, formAction);
  const [summaryState, summaryFormAction, summaryPending] = useActionState(generateReportPackSummaryAction, summaryInitialState);
  const { items: reportPacks, polling, startPolling } = useReportPackListPolling(initialPacks, listMonthlyReportPacks, organizationId);
  const inFlightPack = reportPacks.find((p) => p.status === "pending" || p.status === "processing");
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  useEffect(() => {
    if (state.success) startPolling();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- startPolling is stable; only re-fire on a new success
  }, [state.success]);

  const packColumns: ResponsiveColumn<(typeof reportPacks)[number]>[] = [
    { key: "period", header: "Period", className: "py-2", render: (pack) => `${MONTH_NAMES[pack.month - 1]} ${pack.year}` },
    { key: "status", header: "Status", render: (pack) => REPORT_PACK_STATUS_LABEL[pack.status] ?? pack.status },
    {
      key: "requested",
      header: "Requested",
      className: "text-xs text-muted",
      render: (pack) => new Date(pack.createdAt).toLocaleString("en-GB"),
    },
    {
      key: "download",
      header: "Download",
      render: (pack) =>
        pack.status === "completed" && pack.pdfUrl ? (
          <span className="flex flex-wrap gap-3">
            <a href={pack.pdfUrl} target="_blank" rel="noreferrer" className="text-burgundy underline">
              <Tx>View PDF</Tx>
            </a>
            {pack.pdfDownloadUrl && (
              <a href={pack.pdfDownloadUrl} className="text-burgundy underline">
                <Tx>Download PDF</Tx>
              </a>
            )}
            {pack.xlsxDownloadUrl && (
              <a href={pack.xlsxDownloadUrl} className="text-burgundy underline">
                <Tx>Download Excel</Tx>
              </a>
            )}
          </span>
        ) : pack.status === "failed" ? (
          <span className="text-xs text-danger">{pack.errorMessage ?? "Failed"}</span>
        ) : (
          <span className="text-xs text-muted">{jobStatusText({ status: pack.status as "pending" | "processing" | "completed" | "failed", errorMessage: pack.errorMessage })}</span>
        ),
    },
  ];

  return (
    <div>
      <form onSubmit={keepValuesSubmit} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="organization_id" value={organizationId} />
        <input type="hidden" name="month" value={month} />
        <input type="hidden" name="year" value={year} />
        <ProjectScopeSelect projects={projects} />

        <div>
          <FormField label="Month">
            <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="mt-1 w-40 rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
          >
            {MONTH_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          </FormField>
        </div>

        <div>
          <FormField label="Year">
            <input
            type="number"
            min={2020}
            max={2100}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="mt-1 w-28 rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
          />
          </FormField>
        </div>

        <Button type="submit" disabled={pending || polling}>
          {pending ? "Queuing…" : polling ? renderingLabel(inFlightPack) : "Generate monthly report pack"}
        </Button>

        {aiConfigured && (
          <Button
            type="button"
            disabled={summaryPending}
            onClick={() => {
              const fd = new FormData();
              fd.set("organization_id", organizationId);
              fd.set("month", String(month));
              fd.set("year", String(year));
              summaryFormAction(fd);
            }}
            variant="outline"
          >
            {summaryPending ? "Summarising…" : "Generate AI summary"}
          </Button>
        )}

        {state.error && <p role="alert" className="w-full text-sm text-danger">{state.error}</p>}
        {polling && <p className="w-full text-sm text-muted">{renderingLabel(inFlightPack)} <Tx>— the table below updates automatically when ready…</Tx></p>}
      </form>

      {aiConfigured && (
        <>
          {summaryState.error && <p role="alert" className="mt-2 text-sm text-danger">{summaryState.error}</p>}
          {summaryState.summary && (
            <div className="mt-3 rounded-md border border-border bg-off-white p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">
                <Tx>AI executive summary —</Tx> {MONTH_NAMES[month - 1]} {year} <Tx>(display only, not embedded in the PDF)</Tx>
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{summaryState.summary}</p>
            </div>
          )}
        </>
      )}

      <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-muted"><Tx>Generated report packs</Tx></h3>
      {reportPacks.length === 0 ? (
        <p className="mt-2 text-sm text-muted"><Tx>No report packs generated yet for this organisation.</Tx></p>
      ) : (
        <div className="mt-2">
          <ResponsiveTable
            columns={packColumns}
            rows={reportPacks}
            rowKey={(pack) => pack.id}
            caption="Report packs"
            headRowClassName="border-b border-border text-start text-xs uppercase text-muted"
            thClassName="py-2"
            tdClassName="py-2"
          />
        </div>
      )}
    </div>
  );
}
