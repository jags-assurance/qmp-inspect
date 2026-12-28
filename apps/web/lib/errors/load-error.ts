// What a failed page read means to the person looking at the page. Plain module: the server pages throw these
// errors and the client error screens read them back.
//
// Next hides an error's message from the browser in production but passes `digest` through, so the cause is
// carried there ("load-timeout-1a2b3c"). The same id is in the server log.

export type LoadFailure = "timeout" | "connection";

interface ReadResult {
  error?: { code?: string | null; message?: string | null } | null;
  /** HTTP status supabase-js reports: 0 when the request never got an answer. */
  status?: number;
}

/** A passing database problem (worth retrying), or null for anything else (a permission, a missing column...). */
export function classifyLoadFailure({ error, status }: ReadResult): LoadFailure | null {
  if (!error) return null;
  const code = error.code ?? "";
  const text = error.message ?? "";
  if (code === "57014" || code === "PGRST003" || /statement timeout|canceling statement|timed? ?out/i.test(text)) return "timeout";
  if (/^(08|53|57P)/.test(code) || /^PGRST00[0-2]$/.test(code)) return "connection";
  if (status === 0 || /fetch failed|failed to fetch|ECONN|ETIMEDOUT|socket|network/i.test(text)) return "connection";
  // A count-only (HEAD) read has no body, so its error carries no text; only the status says what happened.
  if (!code && !text && status !== undefined && status >= 500) return "timeout";
  if (status !== undefined && status >= 502 && status <= 504) return "connection";
  return null;
}

/** Labels an error with its cause, when it is a passing one. */
export function withFailureDigest(error: Error, result: ReadResult): Error {
  const kind = classifyLoadFailure(result);
  return kind ? Object.assign(error, { digest: `load-${kind}-${Math.random().toString(36).slice(2, 8)}` }) : error;
}

/** An Error for a failed read of `what` ("the NCR register"), labelled so the error screen can explain it. */
export function loadError(what: string, result: ReadResult): Error {
  const error = new Error(`Could not load ${what}: ${result.error?.message || `no answer from the database (status ${result.status ?? "unknown"})`}`);
  return withFailureDigest(error, result);
}

/**
 * Awaits a read and throws when it failed for a passing reason, so a slow database is never shown as "not
 * found" or an empty list. Any other error is logged and returned as before: some reads are allowed to fail
 * (a column whose migration has not been run yet) and their pages already cope.
 */
export async function loaded<T>(read: PromiseLike<T>, what: string): Promise<T> {
  const result = await read;
  const r = result as ReadResult;
  if (r.error) {
    if (classifyLoadFailure(r)) throw loadError(what, r);
    console.error(`[load] ${what}:`, r.error.code ?? "", r.error.message ?? "");
  }
  return result;
}

/** The cause an error screen can name, read back from the digest. */
export function failureFromDigest(digest: string | undefined): LoadFailure | null {
  const m = /^load-(timeout|connection)-/.exec(digest ?? "");
  return m ? (m[1] as LoadFailure) : null;
}
