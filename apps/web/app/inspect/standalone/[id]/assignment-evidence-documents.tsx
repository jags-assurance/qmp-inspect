"use client";

import { useState } from "react";
import { useActionState } from "@/lib/hooks/use-action-state";
import {
  linkAssignmentEvidenceDocumentAction,
  unlinkAssignmentEvidenceDocumentAction,
  type LinkEvidenceDocumentState,
  type StandaloneAssignmentEvidenceDocumentRow,
} from "@/lib/standalone/actions";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { VaultFilePicker, type VaultPickerFolder } from "@/components/domain/vault-file-picker";
import { Tx } from "@/components/domain/tx";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

const initialState: LinkEvidenceDocumentState = { error: null };

export interface VaultDocumentOption {
  id: string;
  title: string;
  documentReference: string | null;
  folderName: string;
  revision?: string | null;
  status?: string | null;
  createdAt?: string | null;
  fileType?: string | null;
  storagePath?: string | null;
}

/**
 * Links existing vault documents as this standalone assignment's own evidence — the gap flagged
 * live: only photos and signatures existed, with no way to attach a controlled document (a spec
 * sheet, a client-supplied drawing, a prior certificate). Mirrors
 * ItpItemEvidenceDocumentsSection's exact pattern (upload to the project's Vault first, link here).
 */
export function AssignmentEvidenceDocuments({
  assignmentId,
  documents,
  vaultDocuments,
  projectId,
  vaultFolders = [],
  canEdit,
}: {
  assignmentId: string;
  documents: (StandaloneAssignmentEvidenceDocumentRow & { title: string; documentReference: string | null })[];
  vaultDocuments: VaultDocumentOption[];
  projectId?: string;
  vaultFolders?: VaultPickerFolder[];
  canEdit: boolean;
}) {
  const linkedIds = new Set(documents.map((d) => d.vault_document_id));
  const availableDocuments = vaultDocuments.filter((d) => !linkedIds.has(d.id));

  return (
    <div className="p-4">
      <ul className="space-y-1.5">
        {documents.map((doc) => (
          <li key={doc.id} className="flex items-center justify-between rounded border border-border px-3 py-2 text-sm">
            <span className="text-ink">
              {doc.title}
              {doc.documentReference && <span className="text-muted"> ({doc.documentReference})</span>}
            </span>
            {canEdit && (
              <ActionForm action={unlinkAssignmentEvidenceDocumentAction}>
                <input type="hidden" name="assignment_id" value={assignmentId} />
                <input type="hidden" name="link_id" value={doc.id} />
                <Button type="submit" variant="link-danger" size="sm">
                  <Tx>Unlink</Tx>
                </Button>
              </ActionForm>
            )}
          </li>
        ))}
        {documents.length === 0 && <li className="text-sm text-muted"><Tx>No evidence documents linked yet.</Tx></li>}
      </ul>
      {canEdit && (
        <LinkDocumentForm
          assignmentId={assignmentId}
          availableDocuments={availableDocuments}
          projectId={projectId}
          folders={vaultFolders}
        />
      )}
    </div>
  );
}

function LinkDocumentForm({
  assignmentId,
  availableDocuments,
  projectId,
  folders,
}: {
  assignmentId: string;
  availableDocuments: VaultDocumentOption[];
  projectId?: string;
  folders: VaultPickerFolder[];
}) {
  const [state, formAction, pending] = useActionState(linkAssignmentEvidenceDocumentAction, initialState);
  const keepValuesSubmit = useKeepFormValues(state, formAction);
  const [open, setOpen] = useState(false);
  // Saved: close the form instead of leaving it open for a needless Cancel.
  const [shown, setShown] = useState(state);
  if (shown !== state) {
    setShown(state);
    if (!state.error) setOpen(false);
  }

  if (availableDocuments.length === 0 && (!projectId || folders.length === 0)) {
    return (
      <p className="mt-3 text-xs text-muted">
        <Tx>Add the document to the Document Vault first.</Tx>
      </p>
    );
  }

  if (!open) {
    return (
      <Button type="button" onClick={() => setOpen(true)} variant="link" className="mt-3">
        <Tx>+ Link evidence document</Tx>
      </Button>
    );
  }

  return (
    <form onSubmit={keepValuesSubmit} className="mt-3 space-y-2 rounded-md border border-border bg-off-white p-3 text-sm">
      <input type="hidden" name="assignment_id" value={assignmentId} />
      <VaultFilePicker documents={availableDocuments} projectId={projectId} folders={folders} allowUpload />
      {state.error && <p role="alert" className="text-xs text-danger">{state.error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Linking…" : "Link selected files"}
        </Button>
        <Button type="button" onClick={() => setOpen(false)} variant="link-muted" size="sm">
          <Tx>Cancel</Tx>
        </Button>
      </div>
    </form>
  );
}
