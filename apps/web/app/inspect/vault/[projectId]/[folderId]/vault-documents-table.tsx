"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useActionState } from "@/lib/hooks/use-action-state";
import { Badge } from "@/components/ui/badge";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/ui/responsive-table";
import { ApproveDocumentButton } from "./approve-document-button";
import { RejectDocumentButton } from "./reject-document-button";
import { bulkApproveDocumentsAction, type BulkApproveState } from "@/lib/vault/document-control-actions";
import type { VaultDocKind, VaultFileType } from "@/lib/vault/doc-kind";
import { Tx } from "@/components/domain/tx";
import { useTranslate } from "@/lib/i18n/locale-context";
import { Button, buttonVariants } from "@/components/ui/button";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

export interface VaultDocumentTableRow {
  id: string;
  project_id: string;
  folder_id: string;
  title: string;
  document_number: string | null;
  document_reference: string | null;
  revision: string;
  document_date: string | null;
  status: string;
  rejection_reason?: string | null;
  created_at: string;
  uploader_name: string | null;
  /** Who uploaded this revision (segregation of duties: they cannot approve it themselves). */
  uploaded_by?: string | null;
  /** What the document is (generated ITP/NCR/inspection report vs. an upload) and its file type — both colour-coded. */
  kind: VaultDocKind;
  fileType: VaultFileType;
  /** Set only when this document has a configured multi-approver requirement — [approvedCount,
   *  totalCount, amIAPendingApprover]. Undefined means "no requirement configured", the plain
   *  single-click approval path. */
  approverProgress?: [number, number, boolean];
}

const STATUS_TONE: Record<string, "success" | "warning" | "neutral" | "danger"> = {
  approved: "success",
  for_review: "warning",
  superseded: "neutral",
  rejected: "danger",
};

const STATUS_LABEL: Record<string, string> = {
  approved: "Approved",
  for_review: "For review",
  superseded: "Superseded",
  rejected: "Rejected",
};

const FILE_ICON: Record<string, string> = { pdf: "PDF", photo: "IMG", other: "DOC" };

type SortKey = "newest" | "oldest" | "number" | "title" | "status";

const initialBulk: BulkApproveState = { error: null };

function canActOn(row: VaultDocumentTableRow, canApprove: boolean): boolean {
  if (row.status !== "for_review") return false;
  return canApprove || (row.approverProgress ? row.approverProgress[2] : false);
}

export function VaultDocumentsTable({
  rows,
  canApprove,
  viewerId,
  isAdmin = false,
}: {
  rows: VaultDocumentTableRow[];
  canApprove: boolean;
  viewerId?: string;
  isAdmin?: boolean;
}) {
  const tl = useTranslate();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [uploader, setUploader] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [showSuperseded, setShowSuperseded] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkState, bulkAction, bulkPending] = useActionState(bulkApproveDocumentsAction, initialBulk);
  const keepValuesSubmit_bulkAction = useKeepFormValues(bulkState, bulkAction);

  const uploaders = useMemo(
    () => Array.from(new Set(rows.map((r) => r.uploader_name).filter((n): n is string => !!n))).sort(),
    [rows]
  );
  const supersededCount = rows.filter((r) => r.status === "superseded").length;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (!showSuperseded && r.status === "superseded" && status !== "superseded") return false;
      if (status && r.status !== status) return false;
      if (type && r.fileType.key !== type && r.kind.key !== type) return false;
      if (uploader && r.uploader_name !== uploader) return false;
      const d = (r.document_date ?? r.created_at).slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      if (q && !`${r.document_number ?? ""} ${r.document_reference ?? ""} ${r.title}`.toLowerCase().includes(q)) return false;
      return true;
    });
    list.sort((a, b) => {
      switch (sort) {
        case "oldest":
          return a.created_at.localeCompare(b.created_at);
        case "number":
          return (a.document_number ?? "").localeCompare(b.document_number ?? "", undefined, { numeric: true });
        case "title":
          return a.title.localeCompare(b.title);
        case "status":
          return a.status.localeCompare(b.status) || b.created_at.localeCompare(a.created_at);
        default:
          return b.created_at.localeCompare(a.created_at);
      }
    });
    return list;
  }, [rows, query, status, type, uploader, from, to, sort, showSuperseded]);

  const selectedRows = visible.filter((r) => selected.has(r.id));
  const selectedApprovable = selectedRows.filter((r) => canActOn(r, canApprove) && !(viewerId && r.uploaded_by === viewerId));
  // The download route only zips approved documents for non-staff, so a selection with none approved would
  // land on a raw JSON error page; say so here instead.
  const selectedDownloadable = canApprove || selectedRows.some((r) => r.status === "approved");
  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.has(r.id));
  const projectId = rows[0]?.project_id;
  const folderId = rows[0]?.folder_id;
  const filtersActive = !!(query || status || type || uploader || from || to);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function toggleAll() {
    setSelected(allVisibleSelected ? new Set() : new Set(visible.map((r) => r.id)));
  }
  function clearFilters() {
    setQuery("");
    setStatus("");
    setType("");
    setUploader("");
    setFrom("");
    setTo("");
  }

  const fieldCls = "min-h-11 rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy sm:min-h-0";

  const columns: ResponsiveColumn<VaultDocumentTableRow>[] = [
    {
      key: "select",
      header: (
        <input type="checkbox" checked={allVisibleSelected} onChange={toggleAll} aria-label={tl("Select all shown documents")} className="size-4" />
      ),
      cardLabel: null,
      thClassName: "w-10",
      render: (row) => (
        <input
          type="checkbox"
          checked={selected.has(row.id)}
          onChange={() => toggle(row.id)}
          aria-label={`Select ${row.title}`}
          className="mt-1 size-4"
        />
      ),
    },
    {
      key: "document",
      header: "Document",
      cardLabel: null,
      render: (row) => (
        <div className="flex items-start gap-2 text-start">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex h-8 w-9 shrink-0 items-center justify-center rounded border border-border bg-off-white text-xs font-semibold text-muted"
          >
            {FILE_ICON[row.fileType.key] ?? "DOC"}
          </span>
          <div className="min-w-0">
            <Link
              prefetch={false}
              href={`/inspect/vault/${row.project_id}/${row.folder_id}?doc=${row.id}`}
              scroll={false}
              className="inline-flex min-h-11 items-center text-burgundy hover:underline sm:min-h-0 [overflow-wrap:anywhere]"
            >
              {row.title}
            </Link>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
              <span className="doc-id text-ink">{row.document_number ?? "—"}</span>
              {row.document_reference && <span><Tx>Ref</Tx> {row.document_reference}</span>}
              <Badge tone={row.kind.tone}>{row.kind.label}</Badge>
              <Badge tone={row.fileType.tone}>{row.fileType.label}</Badge>
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "rev",
      header: "Rev.",
      cardLabel: "Revision",
      render: (row) => <span className="doc-id text-ink"><Tx>Rev</Tx> {row.revision}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (row) => {
        const named = row.approverProgress ? row.approverProgress[2] : false;
        return (
          <div className="flex flex-col items-start gap-1">
            <Badge showIcon tone={STATUS_TONE[row.status] ?? "neutral"}>{STATUS_LABEL[row.status] ?? row.status}</Badge>
            {row.status === "rejected" && row.rejection_reason && (
              <span className="max-w-48 text-xs text-muted" title={row.rejection_reason}>
                {row.rejection_reason.length > 60 ? `${row.rejection_reason.slice(0, 60)}…` : row.rejection_reason}
              </span>
            )}
            {row.approverProgress && row.status === "for_review" && (
              <span className="text-xs text-muted" title={tl("Named approvers required for this document")}>
                {row.approverProgress[0]}/{row.approverProgress[1]} <Tx>approvers agreed</Tx>{named ? " (you are one)" : ""}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "dated",
      header: "Dated",
      tdClassName: "text-xs text-muted",
      render: (row) => (
        <>
          <div>{row.document_date ? new Date(row.document_date).toLocaleDateString("en-GB") : "—"}</div>
          <div><Tx>added</Tx> {new Date(row.created_at).toLocaleDateString("en-GB")}</div>
        </>
      ),
    },
    {
      key: "added-by",
      header: "Added by",
      render: (row) => (
        <>
          <span className="text-ink">{row.uploader_name ?? (row.kind.generated ? "System" : "—")}</span>
          <span className="block text-xs text-muted">{row.kind.generated ? "Generated" : "Uploaded"}</span>
        </>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      srOnlyHeader: true,
      cardLabel: null,
      render: (row) =>
        canActOn(row, canApprove) ? (
          <span className="flex flex-wrap items-center gap-2 text-start">
            <ApproveDocumentButton
              documentId={row.id}
              projectId={row.project_id}
              folderId={row.folder_id}
              canApproveGenerally={canApprove}
              label={row.approverProgress ? "Agree" : "Approve"}
              uploadedByMe={!!viewerId && row.uploaded_by === viewerId}
              isAdmin={isAdmin}
            />
            <RejectDocumentButton documentId={row.id} projectId={row.project_id} folderId={row.folder_id} />
          </span>
        ) : null,
    },
  ];

  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="space-y-2 border-b border-border p-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tl("Search number, reference, title…")}
            aria-label={tl("Search documents")}
            className={`${fieldCls} w-full sm:max-w-xs`}
          />
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={tl("Filter by status")} className={fieldCls}>
            <option value=""><Tx>All statuses</Tx></option>
            <option value="for_review"><Tx>For review</Tx></option>
            <option value="approved"><Tx>Approved</Tx></option>
            <option value="rejected"><Tx>Rejected</Tx></option>
            <option value="superseded"><Tx>Superseded</Tx></option>
          </select>
          <select value={type} onChange={(e) => setType(e.target.value)} aria-label={tl("Filter by type")} className={fieldCls}>
            <option value=""><Tx>All types</Tx></option>
            <option value="pdf"><Tx>PDF</Tx></option>
            <option value="photo"><Tx>Photo / image</Tx></option>
            <option value="other"><Tx>Office / other files</Tx></option>
            <option value="upload"><Tx>Uploaded</Tx></option>
            <option value="inspection_report"><Tx>Inspection reports</Tx></option>
            <option value="itp"><Tx>ITPs</Tx></option>
            <option value="ncr"><Tx>NCRs</Tx></option>
            <option value="ncr_closeout"><Tx>NCR close-outs</Tx></option>
          </select>
          <select value={uploader} onChange={(e) => setUploader(e.target.value)} aria-label={tl("Filter by uploader")} className={fieldCls}>
            <option value=""><Tx>Anyone</Tx></option>
            {uploaders.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label={tl("Sort documents")} className={fieldCls}>
            <option value="newest"><Tx>Newest first</Tx></option>
            <option value="oldest"><Tx>Oldest first</Tx></option>
            <option value="number"><Tx>Document no.</Tx></option>
            <option value="title"><Tx>Title A-Z</Tx></option>
            <option value="status"><Tx>Status</Tx></option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
          <label className="inline-flex items-center gap-1">
            <Tx>From</Tx>
            <input type="date" max="9999-12-31" value={from} onChange={(e) => setFrom(e.target.value)} className={fieldCls} />
          </label>
          <label className="inline-flex items-center gap-1">
            <Tx>To</Tx>
            <input type="date" max="9999-12-31" value={to} onChange={(e) => setTo(e.target.value)} className={fieldCls} />
          </label>
          <label className="inline-flex min-h-11 items-center gap-1.5 sm:min-h-0">
            <input type="checkbox" checked={showSuperseded} onChange={(e) => setShowSuperseded(e.target.checked)} />
            <Tx>Show superseded</Tx>{supersededCount > 0 ? ` (${supersededCount})` : ""}
          </label>
          {filtersActive && (
            <Button type="button" onClick={clearFilters} variant="link">
              <Tx>Clear filters</Tx>
            </Button>
          )}
          <span className="ms-auto" aria-live="polite">
            {visible.length} <Tx>of</Tx> {rows.length} <Tx>document</Tx>{rows.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {selectedRows.length > 0 && projectId && (
        <div
          role="region"
          aria-label={tl("Bulk actions")}
          className="sticky top-[calc(var(--header-h)+env(safe-area-inset-top))] z-10 flex flex-wrap items-center gap-2 border-b border-border bg-off-white px-3 py-2 text-sm"
        >
          <span className="font-medium text-ink">{selectedRows.length} <Tx>selected</Tx></span>
          {selectedDownloadable ? (
            <a
              href={`/api/vault/${projectId}/download-all?ids=${selectedRows.map((r) => r.id).join(",")}`}
              className={buttonVariants({ variant: "outline" })}
            >
              <Tx>Download selected (.zip)</Tx>
            </a>
          ) : (
            <span className="text-xs text-muted" role="status">
              <Tx>Only approved documents can be downloaded. Select at least one approved document.</Tx>
            </span>
          )}
          {selectedApprovable.length > 0 && (
            <form onSubmit={keepValuesSubmit_bulkAction} className="inline-flex flex-wrap items-center">
              <input type="hidden" name="project_id" value={projectId} />
              <input type="hidden" name="folder_id" value={folderId} />
              {selectedApprovable.map((r) => (
                <input key={r.id} type="hidden" name="document_ids" value={r.id} />
              ))}
              <input
                name="approval_comment"
                required
                minLength={5}
                placeholder={tl("Approval comment (required)")}
                aria-label={tl("Approval comment")}
                className="me-2 min-h-11 rounded-md border border-border bg-surface px-2 text-sm sm:min-h-0 sm:py-1.5"
              />
              <Button
                type="submit"
                disabled={bulkPending}
                variant="outline"
              >
                {bulkPending ? "Approving…" : `Approve ${selectedApprovable.length} for review`}
              </Button>
            </form>
          )}
          <Button type="button" onClick={() => setSelected(new Set())} variant="link-muted" size="sm">
            <Tx>Clear selection</Tx>
          </Button>
          {bulkState.error && (
            <span className="text-xs text-danger" role="alert">
              {bulkState.error}
            </span>
          )}
          {bulkState.approved !== undefined && (
            <span className="text-xs text-muted" role="status">
              <Tx>Approved</Tx> {bulkState.approved}
              {bulkState.skipped && bulkState.skipped.length > 0 ? `; not approved: ${bulkState.skipped.join(" / ")}` : ""}
            </span>
          )}
        </div>
      )}

      <ResponsiveTable
        columns={columns}
        rows={visible}
        rowKey={(row) => row.id}
        caption="Documents in this folder"
        breakpoint="xl"
        bordered
        thClassName="px-3 py-2 font-medium"
        tdClassName="px-3 py-3 align-top"
        rowClassName={(row) => `border-b border-border last:border-0 hover:bg-surface-subtle ${row.status === "superseded" ? "opacity-70" : ""}`}
        cardClassName={(row) => `${row.status === "superseded" ? "opacity-70" : ""}`}
        emptyCellClassName="px-4 py-10 text-center text-sm text-muted"
        empty={
          rows.length === 0
            ? "No documents in this folder yet. Use the upload form below, or drag files onto it."
            : filtersActive
              ? "No documents match these filters."
              : "Only superseded documents are in this folder. Tick 'Show superseded' to see them."
        }
      />
    </div>
  );
}
