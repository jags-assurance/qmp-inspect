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
