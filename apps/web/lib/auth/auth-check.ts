// "We could not check the login" is not "signed out". When the Auth server is unreachable, overloaded or
// rate-limiting, the person's session is still good, so they must not be sent to the login page.

interface AuthErrorLike {
  name?: string;
  status?: number;
  code?: string;
}

/** True when the login could not be checked for a passing reason (network, 5xx, too many requests). */
export function isPassingAuthFailure(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { name, status, code } = error as AuthErrorLike;
  if (name === "AuthRetryableFetchError") return true;
  if (status === 429 || code === "over_request_rate_limit") return true;
  return status !== undefined && status >= 500;
}

/**
 * Shown for the few seconds the Auth server cannot be reached. Nothing is let through unchecked, and the
 * session cookies are left alone, so the page opens as normal once the check works again. It reloads itself.
 */
export const AUTH_UNAVAILABLE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="refresh" content="5" />
<title>Reconnecting — QMP Inspect</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; font-family: Arial, Helvetica, sans-serif; background: #F9F7F4; color: #1C1C1E; }
  main { max-width: 360px; padding: 32px; text-align: center; }
  h1 { font-size: 18px; margin: 0 0 8px; }
  p { font-size: 14px; color: #555; line-height: 1.5; }
</style>
</head>
<body>
<main>
<h1>Reconnecting…</h1>
<p>You are still signed in. The connection dropped for a moment. This page tries again every few seconds.</p>
<p lang="ar" dir="rtl">ما زلت مسجلاً الدخول. انقطع الاتصال للحظة، وستحاول هذه الصفحة مرة أخرى تلقائياً.</p>
</main>
</body>
</html>`;
