"use server";

import { requireSession, isAdminStaff } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { computeDataBookReadiness } from "@/lib/databook/readiness";
import { dataBookGates } from "@/lib/databook/gates";
import { DATA_BOOKS_TABLE } from "@/lib/databook/types";
import { compileDataBookAction, createDataBookAction } from "@/lib/databook/actions";
import { getProjectCloseSummaryAction, updateProjectStatusAction } from "@/lib/projects/actions";
import { countActivitiesWithoutEvidence } from "@/lib/projects/finish-evidence";
import { FINISH_BOOK_TITLE, finishRemaining, nextBookNumber, type FinishItem } from "@/lib/projects/finish";

export interface FinishCheck {
  error: string | null;
  /** What still has to be done first. Empty = the project can be finished now. */
  remaining: FinishItem[];
}

const ADMIN_ONLY = "Only a JAGS Admin can finish a project.";
const NOT_CHECKED = "Could not check the project right now. Nothing was changed. Try again.";

/** What is still open on this project. Reads only. */
export async function getFinishCheckAction(projectId: string): Promise<FinishCheck> {
  const session = await requireSession();
  if (!isAdminStaff(session)) return { error: ADMIN_ONLY, remaining: [] };
  try {
    const [readiness, counts, noEvidence] = await Promise.all([
      computeDataBookReadiness(projectId),
      getProjectCloseSummaryAction(projectId),
      countActivitiesWithoutEvidence(await createSupabaseServerClient(), projectId),
    ]);
    if (!counts) return { error: NOT_CHECKED, remaining: [] };
    return { error: null, remaining: finishRemaining(dataBookGates(readiness, projectId), counts, projectId, noEvidence) };
  } catch (err) {
    console.error("[finish-project] check failed", err);
    return { error: NOT_CHECKED, remaining: [] };
  }
}

export interface FinishProjectState extends FinishCheck {
  done: boolean;
}

const form = (fields: Record<string, string>): FormData => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

/**
 * One button for the end of a project: sets it to Completed, starts the final Data Book and compiles it. Only
 * when nothing is open; it never overrides a check (that stays a separate decision, with a written reason).
 * Each step is the same action the separate buttons use, so permissions, checks and the audit log are the same.
 * Safe to press again: a step already done is skipped.
 */
export async function finishProjectAction(_prev: FinishProjectState, formData: FormData): Promise<FinishProjectState> {
  const projectId = String(formData.get("project_id") ?? "").trim();
  const stop = (error: string | null, remaining: FinishItem[] = []): FinishProjectState => ({ error, remaining, done: false });
  if (!projectId) return stop("Missing project.");

  const check = await getFinishCheckAction(projectId);
  if (check.error || check.remaining.length > 0) return { ...check, done: false };

  const supabase = await createSupabaseServerClient();
  const [{ data: project }, { data: books, error: booksError }] = await Promise.all([
    supabase.from("projects").select("status").eq("id", projectId).maybeSingle<{ status: string }>(),
    supabase
      .from(DATA_BOOKS_TABLE)
      .select("id, book_number, status, override_open_punch_items")
      .eq("project_id", projectId)
      .returns<{ id: string; book_number: string; status: string; override_open_punch_items: boolean | null }[]>(),
  ]);
  if (!project || booksError) return stop(NOT_CHECKED);
  if (project.status === "cancelled") return stop("This project is cancelled. Set it to Active first.");
  const open = (books ?? []).find((b) => b.status === "draft" || b.status === "compiled");
  if (open?.status === "compiled" && open.override_open_punch_items) {
    return stop("The Data Book was compiled earlier, while work was still open, so it is not the final one. Withdraw it on the Data book tab, then press Finish project again.");
  }
  if (!open && (books ?? []).some((b) => b.status === "issued")) {
    return stop("A Data Book was already issued for this project. To make a new one, open the Data book tab and say what changed.");
  }

  if (project.status !== "completed") {
    const closed = await updateProjectStatusAction({ error: null }, form({ project_id: projectId, status: "completed" }));
    if (closed.error) return stop(closed.error);
  }

  let draftId = open?.status === "draft" ? open.id : null;
  if (!open) {
    const bookNumber = nextBookNumber((books ?? []).map((b) => b.book_number));
    const created = await createDataBookAction({ error: null }, form({ project_id: projectId, book_number: bookNumber, title: FINISH_BOOK_TITLE }));
    if (created.error) return stop(`The project is now Completed, but the Data Book was not started: ${created.error}`);
    const { data: book } = await supabase
      .from(DATA_BOOKS_TABLE)
      .select("id")
      .eq("project_id", projectId)
      .eq("status", "draft")
      .limit(1)
      .maybeSingle<{ id: string }>();
    draftId = book?.id ?? null;
    if (!draftId) return stop("The project is now Completed and the Data Book is started. Open the Data book tab to compile it.");
  }
  if (draftId) {
    const compiled = await compileDataBookAction({ error: null }, form({ project_id: projectId, data_book_id: draftId, override: "false" }));
    if (compiled.error) return stop(`The project is now Completed, but the Data Book was not compiled: ${compiled.error}`);
  }
  return { error: null, remaining: [], done: true };
}
