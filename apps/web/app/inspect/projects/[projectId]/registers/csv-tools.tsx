"use client";

import { useActionState } from "@/lib/hooks/use-action-state";
import { importRegisterCsvAction, type ImportRegisterCsvState } from "@/lib/registers/import-actions";
import { FormMessage } from "@/components/ui/form-message";
import type { CsvRegisterKind } from "@/lib/registers/csv-columns";
import { Tx } from "@/components/domain/tx";
import { useTranslate } from "@/lib/i18n/locale-context";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

const initialState: ImportRegisterCsvState = { error: null, lineErrors: [], imported: null, duplicates: 0 };

/** Export / template download for every viewer, plus a CSV import for people who can add entries. */
export function RegisterCsvTools({ projectId, kind, canAdd }: { projectId: string; kind: CsvRegisterKind; canAdd: boolean }) {
  const tl = useTranslate();
  const [state, action, pending] = useActionState(importRegisterCsvAction, initialState);
  const keepValuesSubmit_action = useKeepFormValues(state, action);
  return (
    <Disclosure variant="inline" summary={<><Tx>Import / export CSV</Tx></>} className="my-3 rounded-md border border-border bg-surface px-3 py-2 text-sm">
      <div className="mt-2 flex flex-wrap gap-3 text-xs">
        <a className="inline-flex items-center text-burgundy hover:underline [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:text-sm" href={`/api/registers/export?kind=${kind}&project_id=${projectId}`}>
          <Tx>Export this register (CSV)</Tx>
        </a>
        <a className="inline-flex items-center text-burgundy hover:underline [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:text-sm" href={`/api/registers/export?kind=${kind}&project_id=${projectId}&template=1`}>
          <Tx>Download a blank template</Tx>
        </a>
      </div>
      {canAdd && (
        <form onSubmit={keepValuesSubmit_action} className="mt-3 space-y-2">
          <input type="hidden" name="project_id" value={projectId} />
          <input type="hidden" name="kind" value={kind} />
          <p className="text-xs text-muted">
            <Tx>Paste CSV or choose a file. If any line has a problem, nothing is imported.</Tx>
          </p>
          <textarea name="csv_text" rows={4} className="w-full rounded-md border border-border bg-surface px-2 py-1.5 font-mono text-xs outline-none focus:border-burgundy" aria-label={tl("CSV text")} />
          <input type="file" name="csv_file" accept=".csv,text/csv" className="block text-xs" aria-label={tl("CSV file")} />
          <FormMessage
            error={state.error}
            success={
              state.imported !== null && state.imported > 0
                ? `✓ Imported ${state.imported} entr${state.imported === 1 ? "y" : "ies"}${
                    state.duplicates > 0 ? ` (${state.duplicates} duplicate${state.duplicates === 1 ? "" : "s"} skipped)` : ""
                  }.`
                : null
            }
          />
          {state.lineErrors.length > 0 && (
            <ul className="list-disc ps-5 text-xs text-danger">
              {state.lineErrors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <Button type="submit" disabled={pending} size="sm">
            {pending ? "Importing…" : "Import"}
          </Button>
        </form>
      )}
</Disclosure>
  );
}
