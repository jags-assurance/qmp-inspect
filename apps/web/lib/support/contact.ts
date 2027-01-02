/**
 * The support email shown on /inspect/support and the public pages (U8). It comes from the
 * NEXT_PUBLIC_SUPPORT_EMAIL environment variable; when that is unset or not a plausible address the
 * pages say to ask the administrator instead of showing a made-up contact.
 */
const PLAUSIBLE_EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+$/;

/** The configured support address, or null when unset or malformed (never throws, never guesses). */
export function parseSupportEmail(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  return PLAUSIBLE_EMAIL.test(value) ? value : null;
}

/** Reads the env var with a literal reference so Next inlines it into client bundles too. */
export function getSupportEmail(): string | null {
  return parseSupportEmail(process.env.NEXT_PUBLIC_SUPPORT_EMAIL);
}
