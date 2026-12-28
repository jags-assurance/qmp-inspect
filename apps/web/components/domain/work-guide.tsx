"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { GUIDE_CHANGED_EVENT } from "@/lib/guide/pref";
import { guideView, type GuideAction, type GuideRole } from "@/lib/guide/processes";
import { useTranslate } from "@/lib/i18n/locale-context";
import { setGuidePref } from "./guide-switch";
import { Tx } from "./tx";

const TIP = "data-guide-tip";
const TIP_END = "data-guide-end";
type Marker = { process: string; step: string; skip: string };

const visible = (el: Element) => el.getClientRects().length > 0;
const pressable = (el: Element) => !(el instanceof HTMLButtonElement && el.disabled);

/** The first action whose button is on screen and can be pressed. */
function findTarget(actions: GuideAction[]): { el: HTMLElement; say: string } | null {
  // A side panel or dialog covers the page: look only inside the top one when it is open.
  const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')).filter(visible);
  const scope: ParentNode = dialogs.at(-1) ?? document;
  for (const a of actions) {
    const el = Array.from(scope.querySelectorAll<HTMLElement>(`[data-guide="${a.target}"]`)).find((e) => visible(e) && pressable(e));
    if (el) return { el, say: a.say };
  }
  return null;
}

/**
 * The step-by-step guide: a strip under the header that says which step this record is on, whose turn it is and what
 * to fill in, and a ring with a short label on the button to press next. Shows only on pages with a <GuideMarker>.
 */
export function WorkGuide({ role, initialOn }: { role: GuideRole; initialOn: boolean }) {
  const tl = useTranslate();
  const pathname = usePathname();
  const [on, setOn] = useState(initialOn);
  const [marker, setMarker] = useState<Marker | null>(null);
  const [hasTarget, setHasTarget] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onChange = (e: Event) => setOn((e as CustomEvent<boolean>).detail);
    window.addEventListener(GUIDE_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(GUIDE_CHANGED_EVENT, onChange);
  }, []);

  // Kept in a ref: the translate function is new on every render and must not restart the observer.
  const refreshRef = useRef(() => {});
  const refresh = () => {
    const m = document.querySelector<HTMLElement>("[data-guide-process]");
    const next = m ? { process: m.dataset.guideProcess ?? "", step: m.dataset.guideStep ?? "", skip: m.dataset.guideSkip ?? "" } : null;
    setMarker((old) => (old?.process === next?.process && old?.step === next?.step && old?.skip === next?.skip ? old : next));

    const step = next && guideView(next.process, next.step, role, next.skip.split(","))?.current;
    const hit = step && step.yours ? findTarget(step.actions) : null;
    for (const el of document.querySelectorAll(`[${TIP}]`)) if (el !== hit?.el) {
      el.removeAttribute(TIP);
      el.removeAttribute(TIP_END);
    }
    if (hit) {
      const tip = tl(hit.say);
      if (hit.el.getAttribute(TIP) !== tip) hit.el.setAttribute(TIP, tip);
      // A narrow button near the far edge: grow the label the other way, so it stays on the screen.
      const r = hit.el.getBoundingClientRect();
      const room = document.documentElement.dir === "rtl" ? r.right : window.innerWidth - r.left;
      hit.el.toggleAttribute(TIP_END, room < 300 && r.width < 260 && window.innerWidth - room > 260);
    }
    setHasTarget(!!hit);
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
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "open", "data-guide-step", "data-guide-process", "data-guide"] });
    return () => {
      cancelAnimationFrame(frame);
      mo.disconnect();
      for (const el of document.querySelectorAll(`[${TIP}]`)) {
        el.removeAttribute(TIP);
        el.removeAttribute(TIP_END);
      }
    };
  }, [on, pathname, role]);

  const view = on && marker ? guideView(marker.process, marker.step, role, marker.skip.split(",")) : null;
  if (!view) return null;
  const { current } = view;

  return (
    <section aria-label={tl("Step-by-step guide")} className="no-print mb-4 rounded-lg border border-gold/60 bg-gold/10 px-3 py-2.5 text-sm text-ink sm:px-4">
      <div>
        <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 basis-64">
            <p className="font-medium" role="status">
              {current ? (
                <>
                  <span className="text-muted"><Tx>Step</Tx> {view.index + 1} <Tx>of</Tx> {view.steps.length}:</span> <Tx>{current.title}</Tx>
                </>
              ) : (
                <Tx>{view.done}</Tx>
              )}
            </p>
            {current && (
              <p className="mt-0.5 text-muted">
                {current.yours ? <Tx>{current.say}</Tx> : <><Tx>Waiting for:</Tx> <span className="text-ink"><Tx>{current.who}</Tx></span>. <Tx>You have nothing to press here now.</Tx></>}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {hasTarget && (
              <button
                type="button"
                onClick={() => {
                  const el = document.querySelector<HTMLElement>(`[${TIP}]`);
                  el?.scrollIntoView({ block: "center", behavior: "smooth" });
                  el?.focus({ preventScroll: true });
                }}
                className="min-h-8 font-medium text-burgundy underline [@media(pointer:coarse)]:min-h-11"
              >
                <Tx>Show me</Tx>
              </button>
            )}
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-8 text-ink underline [@media(pointer:coarse)]:min-h-11">
              {open ? <Tx>Hide steps</Tx> : <Tx>All steps</Tx>}
            </button>
            <button type="button" onClick={() => setGuidePref(false)} className="min-h-8 text-muted underline [@media(pointer:coarse)]:min-h-11" title={tl("You can turn it on again from the dashboard")}>
              <Tx>Turn off</Tx>
            </button>
          </div>
        </div>
        {open && (
          <ol className="mt-2 grid gap-1.5 border-t border-gold/40 pt-2 sm:grid-cols-2 lg:grid-cols-3">
            {view.steps.map((s, i) => (
              <li key={s.id} aria-current={s.state === "now" ? "step" : undefined} className={s.state === "now" ? "font-medium" : "text-muted"}>
                {s.state === "done" ? "✓" : `${i + 1}.`} <Tx>{s.title}</Tx>
                <span className="block ps-4 text-xs font-normal text-muted"><Tx>{s.who}</Tx></span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
