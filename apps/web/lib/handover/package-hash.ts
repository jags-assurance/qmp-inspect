// S7-10: server-side re-hash of the handover package. The browser computes the package SHA-256 before
// upload, but a certificate must not rest on a client-supplied fingerprint: before issuing, the server
// streams the stored object back out of Storage, hashes the bytes it actually holds, and compares.
// Kept free of "use server" so the pure parts unit-test cleanly.

import { createHash } from "node:crypto";

/** Packages above this size are refused rather than hashed (a runaway stream must not tie up the action). */
export const MAX_VERIFY_BYTES = 1024 * 1024 * 1024;

export interface HashResult {
  sha256: string;
  bytes: number;
}

/** Streaming SHA-256 over any async byte source (a fetch body, a Node stream, a test array). */
export async function sha256OfChunks(chunks: AsyncIterable<Uint8Array>, maxBytes: number = MAX_VERIFY_BYTES): Promise<HashResult> {
  const hash = createHash("sha256");
  let bytes = 0;
  for await (const chunk of chunks) {
    bytes += chunk.byteLength;
    if (bytes > maxBytes) throw new PackageTooLargeError(maxBytes);
    hash.update(chunk);
  }
  return { sha256: hash.digest("hex"), bytes };
}

export class PackageTooLargeError extends Error {
  constructor(maxBytes: number) {
    super(`Package is larger than ${Math.round(maxBytes / 1024 / 1024)} MB and cannot be verified`);
    this.name = "PackageTooLargeError";
  }
}

export type PackageVerification =
  | { ok: true; sha256: string; bytes: number }
  | { ok: false; reason: "mismatch" | "empty" | "too_large" | "unreadable" | "outdated"; message: string };

/** Compares a server-computed hash with the one the browser reported. */
export function comparePackageHash(claimedSha256: string, computed: HashResult): PackageVerification {
  if (computed.bytes === 0) {
    return { ok: false, reason: "empty", message: "The uploaded package file is empty. Upload it again." };
  }
  if (computed.sha256 !== claimedSha256.trim().toLowerCase()) {
    return {
      ok: false,
      reason: "mismatch",
      message: "The uploaded package does not match its fingerprint (it may have been altered or truncated during upload). Re-upload the file and try again.",
    };
  }
  return { ok: true, sha256: computed.sha256, bytes: computed.bytes };
}

const HEAD_BYTES = 8192;

/** Passes the chunks through and keeps the first bytes, where our own PDFs carry their title and print time. */
async function* keepHead(chunks: AsyncIterable<Uint8Array>, head: Uint8Array[]): AsyncGenerator<Uint8Array> {
  let kept = 0;
  for await (const chunk of chunks) {
    if (kept < HEAD_BYTES) {
      const part = chunk.slice(0, HEAD_BYTES - kept);
      head.push(part);
      kept += part.byteLength;
    }
    yield chunk;
  }
}

/**
 * True when the file is this Data Book as printed by the app BEFORE the book was compiled, i.e. a draft.
 * Certifying one would hand the client a "not for issue" document for good. Anything the app did not print
 * (a ZIP, a scan, a merged PDF) cannot be recognised and is left to the person issuing.
 */
export function isPrintFromBeforeCompile(head: string, book: { bookNumber: string; compiledAt: string | null }): boolean {
  if (!head.startsWith("%PDF-") || !book.compiledAt || !/\/Producer \(Skia\/PDF/.test(head)) return false;
  const title = /\/Title \(([^)]*)\)/.exec(head)?.[1];
  if (title !== book.bookNumber && title !== `${book.bookNumber} Project Data Book`) return false;
  const d = /\/CreationDate \(D:(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\+00'00'\)/.exec(head);
  if (!d) return false;
  const printed = Date.UTC(+d[1], +d[2] - 1, +d[3], +d[4], +d[5], +d[6]);
  // The print time has whole seconds only.
  return printed < Math.floor(Date.parse(book.compiledAt) / 1000) * 1000;
}

/** Minimal slice of the Supabase client this needs, so tests can fake it. */
export interface SignedUrlClient {
  storage: {
    from(bucket: string): {
      createSignedUrl(path: string, expiresIn: number): Promise<{ data: { signedUrl: string } | null; error: { message: string } | null }>;
    };
  };
}

type FetchLike = (url: string) => Promise<{ ok: boolean; status: number; body: ReadableStream<Uint8Array> | null }>;

/**
 * Re-hashes the stored package and checks it against the browser's claim. Never throws: any failure to
 * read the object comes back as `unreadable` (the caller fails closed and asks the user to retry).
 */
export async function verifyStoredPackageHash(
  client: SignedUrlClient,
  bucket: string,
  path: string,
  claimedSha256: string,
  fetchImpl: FetchLike = (url) => fetch(url) as unknown as ReturnType<FetchLike>,
  book?: { bookNumber: string; compiledAt: string | null }
): Promise<PackageVerification> {
  try {
    const { data, error } = await client.storage.from(bucket).createSignedUrl(path, 120);
    if (error || !data?.signedUrl) {
      return { ok: false, reason: "unreadable", message: "Could not read the uploaded package back from storage to verify it. Try again." };
    }
    const res = await fetchImpl(data.signedUrl);
    if (!res.ok || !res.body) {
      return { ok: false, reason: "unreadable", message: "Could not read the uploaded package back from storage to verify it. Try again." };
    }
    const head: Uint8Array[] = [];
    const computed = await sha256OfChunks(keepHead(res.body as unknown as AsyncIterable<Uint8Array>, head));
    const result = comparePackageHash(claimedSha256, computed);
    if (result.ok && book && isPrintFromBeforeCompile(Buffer.concat(head).toString("latin1"), book)) {
      return {
        ok: false,
        reason: "outdated",
        message: `This file is a draft: ${book.bookNumber} was printed before it was compiled. Nothing was issued. Generate the Data Book PDF again, download the new copy, and use that file.`,
      };
    }
    return result;
  } catch (err) {
    if (err instanceof PackageTooLargeError) {
      return { ok: false, reason: "too_large", message: "The package is too large to verify on the server. Split it or reduce its size." };
    }
    console.error("[handover] package re-hash failed:", err instanceof Error ? err.message : err);
    return { ok: false, reason: "unreadable", message: "Could not verify the uploaded package right now. Nothing was issued; try again." };
  }
}
