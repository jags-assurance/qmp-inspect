"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getGuideProcess, guideView, type GuideAction, type GuideRole } from "@/lib/guide/processes";
import { jobPlace } from "@/lib/guide/jobs";
import { addressPattern, pageGuideFor, type PageGuideEntry } from "@/lib/guide/pages";
import { clickStates, GUIDE_VERB, parseTarget, type ClickState } from "@/lib/guide/clicks";
import { useTranslate } from "@/lib/i18n/locale-context";
import { useGuideMode } from "./guide-mode";
import { Tx } from "./tx";

const TIP = "data-guide-tip";
const ATTRS = [TIP, "data-guide-key", "data-guide-n", "data-guide-state", "data-guide-end", "data-guide-tight"];
/** The space a label needs: its words, its number and its edges. */
const labelWidth = (text: string) => Math.min(304, text.length * 7.6 + 46);
type Marker = { process: string; step: string; skip: string };
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
/** One numbered label, as shown in the strip. */
type Click = { n: number; text: string; state: ClickState };

const CONTROLS = "input:not([type=hidden]),select,textarea";
const visible = (el: Element) => el.getClientRects().length > 0;

/** The box around one field: its label or the wrapper that holds only this field. */
function fieldBox(el: Control): HTMLElement | null {
  const box = el.closest("label") ?? el.parentElement;
  if (!box) return null;
  const names = new Set(Array.from(box.querySelectorAll<Control>(CONTROLS)).map((c) => c.name).filter(Boolean));
  return names.size > 1 ? null : box;
}

function filled(box: HTMLElement, kind: GuideAction["do"]): boolean {
  if (box.dataset.guideDone) return box.dataset.guideDone === "true";
  if (kind === "press") return false;
  const controls = Array.from(box.querySelectorAll<Control>(CONTROLS));
  const toggles = controls.filter((c): c is HTMLInputElement => c instanceof HTMLInputElement && (c.type === "radio" || c.type === "checkbox"));
  if (toggles.some((c) => c.type === "radio") || kind === "tick") return toggles.some((c) => c.checked);
  return controls.some((c) => !toggles.includes(c as HTMLInputElement) && c.value.trim() !== "");
}

interface Found {
  el: HTMLElement;
  text: string;
  done: boolean;
  blocked: boolean;
}

/** A button's own words, without its arrow, its dots or a count such as "(3)". */
const words = (el: Element) => (el.textContent ?? "").replace(/[▸›→…]/g, "").replace(/\s+/g, " ").replace(/\(\d+\)\s*$/, "").trim();

/** A link by address, a button by its words, or the search box: used on pages that have no hooks of their own. */
function findOnPage(t: ReturnType<typeof parseTarget>, scope: ParentNode, tl: (s: string) => string): HTMLElement | null {
  const main = scope instanceof Document ? document.getElementById("main-content") : (scope as HTMLElement);
  const pick = (selector: string, ok: (el: HTMLElement) => boolean) =>
    Array.from(main?.querySelectorAll<HTMLElement>(selector) ?? []).find((el) => visible(el) && !el.closest("[data-work-guide]") && ok(el)) ?? null;
  if (t.link) {
    const address = addressPattern(t.link);
    return pick("a[href]", (el) => address.test(el.getAttribute("href") ?? ""));
  }
  if (t.text) {
    const wanted = [t.text, tl(t.text)];
    return pick("button,summary,a,[role=tab]", (el) => wanted.includes(words(el)));
  }
  return pick("input[type=search],input[placeholder^=Search]", () => true)?.parentElement ?? null;
}

/** Everything this step asks for that is on the page now, in order. */
function findClicks(actions: GuideAction[], tl: (s: string) => string): Found[] {
  // A side panel or dialog covers the page: look only inside the top one when it is open.
  const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')).filter(visible);
  const scope: ParentNode = dialogs.at(-1) ?? document;
  const found: Found[] = [];
  for (const a of actions) {
    if ((a.fallback && found.length > 0) || (a.after && found.length === 0)) continue;
    const t = parseTarget(a.target);
    const root = t.within ? scope.querySelector(`[data-guide="${t.within}"]`) : scope;
    if (!root) continue;
    const el = t.link || t.text || t.search
      ? findOnPage(t, scope, tl)
      : t.field
      ? Array.from(root.querySelectorAll<Control>(`[name="${t.field}"]`)).filter((c) => c.type !== "hidden" && !c.matches(":disabled")).map(fieldBox).find((b) => b && visible(b))
      : Array.from(root.querySelectorAll<HTMLElement>(`[data-guide="${t.id}"]`)).find(visible);
    if (!el || found.some((f) => f.el === el)) continue;
    const label = a.label ? tl(a.label) : (el.textContent ?? "").replace(/[→…]/g, "").trim();
    found.push({ el, text: `${tl(GUIDE_VERB[a.do])}: ${label}`, done: filled(el, a.do), blocked: el.matches(":disabled") });
  }
  return found;
}

function clearLabels(keep: HTMLElement[] = []) {
  for (const el of document.querySelectorAll<HTMLElement>(`[${TIP}]`)) if (!keep.includes(el)) for (const a of ATTRS) el.removeAttribute(a);
}

function setAttr(el: HTMLElement, name: string, value: string) {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

/** Brings a numbered label into view and puts the cursor in its box. */
function goTo(n: number) {
  const el = document.querySelector<HTMLElement>(`[${TIP}][data-guide-key="${n}"]`);
  if (!el) return;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  // The box itself, not a small option beside it (such as "Mark up each photo").
  const box = el.querySelector<HTMLElement>("input:not([type=hidden],[type=checkbox]),select,textarea") ?? el.querySelector<HTMLElement>(`${CONTROLS},button`);
  (el.matches("button,a") ? el : (box ?? el)).focus({ preventScroll: true });
}

/**
 * The step-by-step guide. A strip under the header says which step this record is on and whose turn it is. When it is
 * the reader's turn, every box to fill and button to press gets a numbered label: burgundy for the one to do now, a
 * green tick once it is done. A page without a <GuideMarker> shows its own guide from lib/guide/pages.ts.
 */
export function WorkGuide({ role }: { role: GuideRole }) {
  const tl = useTranslate();
  const pathname = usePathname();
  const { on, setOn } = useGuideMode();
  const [marker, setMarker] = useState<Marker | null>(null);
  const [clicks, setClicks] = useState<Click[]>([]);
  /** Where the next label is when neither it nor the strip is on the screen. */
  const [away, setAway] = useState<"up" | "down" | null>(null);
  const [open, setOpen] = useState(false);
  /** The page's own guide, on pages that do not show one record of a process. */
  const [page, setPage] = useState<PageGuideEntry | null>(null);
  const strip = useRef<HTMLElement>(null);

  // Kept in a ref: the translate function is new on every render and must not restart the observer.
  const refreshRef = useRef(() => {});
  const refresh = () => {
    const m = document.querySelector<HTMLElement>("[data-guide-process]");
    const next = m ? { process: m.dataset.guideProcess ?? "", step: m.dataset.guideStep ?? "", skip: m.dataset.guideSkip ?? "" } : null;
    setMarker((old) => (old?.process === next?.process && old?.step === next?.step && old?.skip === next?.skip ? old : next));

    const step = next && guideView(next.process, next.step, role, next.skip.split(","))?.current;
    const known = next && getGuideProcess(next.process);
    const query = new URLSearchParams(window.location.search);
    const own = known ? null : pageGuideFor(window.location.pathname, query.get("section"), query.get("tab"));
    setPage(own);
    const found = own ? findClicks(own.actions, tl) : step && step.yours ? findClicks(step.actions, tl) : [];
    const states: ClickState[] = own && !own.form ? found.map(() => "info") : clickStates(found);
    clearLabels(found.map((f) => f.el));
    found.forEach(({ el, text }, i) => {
      setAttr(el, TIP, text);
      setAttr(el, "data-guide-key", String(i + 1));
      setAttr(el, "data-guide-n", states[i] === "done" ? "✓" : String(i + 1));
      setAttr(el, "data-guide-state", states[i]);
      // No room up to the far edge: grow the label the other way, so it stays on the screen.
      const need = labelWidth(text);
      const r = el.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      const room = document.documentElement.dir === "rtl" ? r.right : width - r.left;
      el.toggleAttribute("data-guide-end", room < need && width - room + r.width > need);
    });
    // Labels side by side: one that would cover its neighbour, or run off the screen, shows only its number.
    const rows = found.map(({ el, text }) => {
      const r = el.getBoundingClientRect();
      const need = labelWidth(text);
      const fromRight = el.hasAttribute("data-guide-end") !== (document.documentElement.dir === "rtl");
      return { el, top: r.top, start: fromRight ? r.right - need : r.left, end: fromRight ? r.right : r.left + need, edge: fromRight ? r.right : r.left, fromRight };
    });
    const tight = new Set<(typeof rows)[number]>();
    const shrink = (a: (typeof rows)[number]) => {
      tight.add(a);
      if (a.fromRight) a.start = a.end - 30;
      else a.end = a.start + 30;
    };
    const beside = (a: (typeof rows)[number]) => rows.filter((b) => b !== a && Math.abs(a.top - b.top) < 34);
    for (const a of rows) {
      const covers = beside(a).some((b) => (a.fromRight ? b.edge < a.edge && a.start < b.edge : b.edge > a.edge && a.end > b.edge - 8));
      if (covers || a.start < -8 || a.end > document.documentElement.clientWidth + 8) shrink(a);
    }
    // Two that grow towards each other: the first keeps its words.
    for (const a of [...rows].reverse()) if (!tight.has(a) && beside(a).some((b) => a.start < b.end && b.start < a.end)) shrink(a);
    for (const a of rows) a.el.toggleAttribute("data-guide-tight", tight.has(a));
    const list = found.map((f, i) => ({ n: i + 1, text: f.text, state: states[i] }));
    setClicks((old) => (JSON.stringify(old) === JSON.stringify(list) ? old : list));

    const now = found[states.indexOf("now")]?.el.getBoundingClientRect();
    const stripGone = (strip.current?.getBoundingClientRect().bottom ?? 0) < 56;
    const inDialog = !!found[0]?.el.closest('[role="dialog"]');
    setAway(!now || !stripGone || inDialog ? null : now.bottom < 56 ? "up" : now.top > window.innerHeight - 24 ? "down" : null);
  };
  useEffect(() => {
    refreshRef.current = refresh;
  });

  useEffect(() => {
    if (!on) return;
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => refreshRef.current());
    };
    schedule();
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "open", "data-guide-step", "data-guide-process", "data-guide", "data-guide-done"] });
    const events = ["input", "change", "scroll", "resize"] as const;
    for (const e of events) window.addEventListener(e, schedule, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      mo.disconnect();
      for (const e of events) window.removeEventListener(e, schedule, { capture: true });
      clearLabels();
    };
  }, [on, pathname, role]);

  const view = on && marker ? guideView(marker.process, marker.step, role, marker.skip.split(",")) : null;
  if (!on || (!view && !page)) return null;
  const current = view?.current ?? null;
  const single = !view || view.steps.length === 1;
  const say = page?.say ?? (current?.yours ? current.say : null);
  const now = clicks.find((c) => c.state === "now");
  const place = page ? jobPlace(role, { page: page.id }) : marker ? jobPlace(role, marker) : null;
  const finished = !page && !current;
  const link = "min-h-8 underline [@media(pointer:coarse)]:min-h-11";

  return (
    <>
      <section ref={strip} data-work-guide="" aria-label={tl("Step-by-step guide")} className="no-print mb-4 rounded-lg border border-border bg-surface px-3 py-3 text-sm text-ink shadow-xs sm:px-4">
        <div className="flex flex-wrap items-start gap-x-4 gap-y-1">
          <div className="min-w-0 flex-1 basis-64">
            {place && (
              <Link href={`/inspect/guide?job=${place.job.key}`} className="mb-1 inline-flex min-h-6 items-center gap-1 text-xs font-medium text-burgundy hover:underline [@media(pointer:coarse)]:min-h-11">
                <span><Tx>Process</Tx> {place.n} <Tx>of</Tx> {place.of}: <Tx>{place.job.name}</Tx></span>
              </Link>
            )}
            <p className="font-semibold" role="status">
              {page ? (
                <Tx>{page.title}</Tx>
              ) : current ? (
                <>
                  {!single && view && <span className="me-1.5 inline-block rounded-full bg-brand-soft px-2 py-0.5 text-xs text-burgundy"><Tx>Step</Tx> {view.index + 1} <Tx>of</Tx> {view.steps.length}</span>}
                  <Tx>{current.title}</Tx>
                </>
              ) : (
                <Tx>{view?.done ?? ""}</Tx>
              )}
            </p>
            {finished && place?.next && (
              <Link href={place.next.href.includes("/settings") && role !== "admin" ? `/inspect/guide?job=${place.next.key}` : place.next.href} className="mt-1 inline-flex min-h-8 items-center font-medium text-burgundy underline [@media(pointer:coarse)]:min-h-11">
                <span><Tx>Next process:</Tx> <Tx>{place.next.name}</Tx> →</span>
              </Link>
            )}
            {(say || current) && (
              <p className="mt-1 text-muted">
                {say ? <Tx>{say}</Tx> : <><Tx>Waiting for:</Tx> <span className="text-ink"><Tx>{current?.who ?? ""}</Tx></span>. <Tx>You have nothing to press here now.</Tx></>}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {!single && (
              <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`${link} text-ink`}>
                {open ? <Tx>Hide steps</Tx> : <Tx>All steps</Tx>}
              </button>
            )}
            {pathname !== "/inspect/guide" && (
              <Link href="/inspect/guide" className={`inline-flex items-center ${link} text-ink`}><Tx>All processes</Tx></Link>
            )}
            <button type="button" onClick={() => setOn(false)} className={`${link} text-muted`} title={tl("You can turn it on again at the top of the page")}>
              <Tx>Turn off</Tx>
            </button>
          </div>
        </div>
        {clicks.length > 0 && (
          <ol aria-label={tl("What to fill in and press")} className="mt-2.5 flex flex-wrap gap-2">
            {clicks.map((c) => (
              <li key={c.n}>
                <button
                  type="button"
                  onClick={() => goTo(c.n)}
                  aria-current={c.state === "now" ? "step" : undefined}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border py-1 pe-3 ps-1.5 text-start text-xs font-medium [@media(pointer:coarse)]:min-h-11 ${
                    c.state === "now" ? "border-burgundy bg-burgundy text-white" : c.state === "done" ? "border-success/40 bg-success-soft text-success" : "border-burgundy/40 bg-surface text-ink hover:border-burgundy"
                  }`}
                >
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-bold ${c.state === "now" ? "bg-gold text-ink" : c.state === "done" ? "bg-success text-white" : "bg-burgundy text-white"}`}>
                    {c.state === "done" ? "✓" : c.n}
                  </span>
                  {c.text}
                  {c.state === "done" && <span className="sr-only"> <Tx>(done)</Tx></span>}
                </button>
              </li>
            ))}
          </ol>
        )}
        {open && !single && view && (
          <ol className="mt-3 grid gap-1.5 border-t border-border pt-2 sm:grid-cols-2 lg:grid-cols-3">
            {view.steps.map((s, i) => (
              <li key={s.id} aria-current={s.state === "now" ? "step" : undefined} className={s.state === "now" ? "font-medium" : "text-muted"}>
                {s.state === "done" ? "✓" : `${i + 1}.`} <Tx>{s.title}</Tx>
                <span className="block ps-4 text-xs font-normal text-muted"><Tx>{s.who}</Tx></span>
              </li>
            ))}
          </ol>
        )}
      </section>
      {away && now && (
        <button
          type="button"
          onClick={() => goTo(now.n)}
          className="no-print fixed start-1/2 top-[4.25rem] z-[19] inline-flex min-h-10 max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full bg-burgundy py-1.5 pe-4 ps-2 text-xs font-medium text-white shadow-lg [@media(pointer:coarse)]:min-h-11 rtl:translate-x-1/2"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gold font-bold text-ink">{now.n}</span>
          <span className="truncate"><Tx>Next</Tx> · {now.text}</span>
          <span aria-hidden="true">{away === "up" ? "↑" : "↓"}</span>
        </button>
      )}
    </>
  );
}
