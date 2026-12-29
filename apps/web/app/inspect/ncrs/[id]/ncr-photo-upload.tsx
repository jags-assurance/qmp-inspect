"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { addNcrPhotoAction } from "@/lib/ncrs/actions";
import { compressImageFile } from "@/lib/media/compress-image";
import { HeicConversionError } from "@/lib/media/heic";
import { usePhotoMarkup, useMarkupPreference } from "@/components/domain/photo-markup";
import { Tx } from "@/components/domain/tx";

/**
 * The file itself goes straight from the browser to the "inspection-evidence" Storage bucket;
 * once that succeeds, addNcrPhotoAction is called directly (Server Actions can be invoked like any
 * async function from a Client Component, not only via a <form>) to record where it landed.
 */
export function NcrPhotoUpload({ ncrId, projectId, onUploaded }: { ncrId: string; projectId: string; onUploaded?: () => void }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { markup, dialog: markupDialog } = usePhotoMarkup();
  const { markupFirst, setMarkupFirst } = useMarkupPreference();

  async function uploadOne(rawFile: File): Promise<string | null> {
    let file: File;
    try {
      file = await compressImageFile(rawFile);
    } catch (err) {
      if (err instanceof HeicConversionError) return err.message;
      throw err;
    }

    const supabase = createSupabaseBrowserClient();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    // Real bug found live: this used to write to `ncrs/{ncrId}/...` — a path prefix no
    // storage.objects RLS policy on this bucket recognizes at all (the recognized ones are the
    // project id itself as the first segment, or one of 'standalone'/'vault'/'expected-records').
    // Every NCR photo upload was therefore silently blocked by RLS, surfacing as this generic
    // "Upload failed" message. Using {project_id}/ncrs/{ncrId}/... matches the existing general
    // project-path policy (inspection_evidence_insert) instead of needing a new migration.
    const path = `${projectId}/ncrs/${ncrId}/${Date.now()}-${safeName}`;

    const { error: uploadError } = await supabase.storage.from("inspection-evidence").upload(path, file);
    if (uploadError) return "Upload failed. Check your connection and try again.";

    const formData = new FormData();
    formData.set("ncr_id", ncrId);
    formData.set("storage_path", path);
    const result = await addNcrPhotoAction({ error: null }, formData);
    return result.error;
  }

  // Round-table field-usability finding: batch-select several photos at once instead of one tap
  // per photo, uploaded sequentially here so each still gets its own compress/upload handling.
  async function runHandleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    setUploading(true);
    setError(null);

    let lastError: string | null = null;
    for (const original of files) {
      let file = original;
      if (markupFirst && original.type.startsWith("image/") && original.type !== "image/heic") {
        const marked = await markup(original);
        if (!marked) continue; // discarded in the editor
        file = marked;
      }
      const err = await uploadOne(file);
      if (err) lastError = err;
    }
    if (lastError) setError(lastError);

    setUploading(false);
    onUploaded?.();
    if (inputRef.current) inputRef.current.value = "";
  }

  /** A dropped connection must end in a message, never in a button that stays busy. */
  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    try {
      await runHandleFileChange(e);
    } catch {
      setError("The connection dropped, so some photos were not uploaded. Check which are listed and add the rest again.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="mt-4 border-t border-border pt-4">
      <div data-guide="ncr-photo">
      <label className="block text-xs text-muted"><Tx>Upload photo evidence</Tx></label>
      <label className="mt-1 flex items-center gap-2 text-xs text-muted">
        <input type="checkbox" checked={markupFirst} onChange={(e) => setMarkupFirst(e.target.checked)} />
        <Tx>Mark up each photo before upload</Tx>
      </label>
      {markupDialog}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        disabled={uploading}
        onChange={handleFileChange}
        className="mt-1 block text-sm text-ink file:me-3 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-ink hover:file:bg-off-white disabled:opacity-50"
      />
      </div>
      {uploading && <p className="mt-1 text-xs text-muted"><Tx>Uploading…</Tx></p>}
      {error && <p role="alert" className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
}
