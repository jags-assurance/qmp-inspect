/** The one-time code from an email: 6 to 10 digits (the length is a Supabase setting). Spaces and dashes from copying are ignored. */
export function normaliseEmailCode(raw: string | null | undefined): string | null {
  const digits = String(raw ?? "").replace(/[\s-]+/g, "");
  return /^\d{6,10}$/.test(digits) ? digits : null;
}
