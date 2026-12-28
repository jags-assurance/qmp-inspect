import { getSharedBrowser } from "../browserPool";
import { withBidi } from "./bidi";
import { documentPdfOptions, type DocumentIdentity } from "./documentDesign";
import { setHtmlContentAndSettle } from "./renderHtml";

const MAX_LOGO_BYTES = 3 * 1024 * 1024;

/**
 * The title block is drawn by Chrome outside the page, where a remote image is not loaded in time, so the client's
 * logo is fetched first and embedded. A logo that cannot be read falls back to the JAGS one: branding never blocks a document.
 */
export async function inlineLogo(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith("data:image/")) return url;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!res.ok || !/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(type)) throw new Error(`status ${res.status}, type ${type || "unknown"}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_LOGO_BYTES) throw new Error(`${bytes.length} bytes is too large`);
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch (err) {
    console.warn(`[printDocument] Client logo left out: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

/** Prints any document with the shared page setup, title block and footer. */
export async function printDocument(html: string, identity: DocumentIdentity): Promise<Buffer> {
  const logoUrl = await inlineLogo(identity.branding?.logoUrl);
  const branded: DocumentIdentity = { ...identity, branding: { ...identity.branding, logoUrl } };
  const browser = await getSharedBrowser();
  const page = await browser.newPage();
  try {
    await setHtmlContentAndSettle(page, withBidi(html));
    return Buffer.from(await page.pdf(documentPdfOptions(branded)));
  } finally {
    await page.close();
  }
}
