"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { GUIDE_MODE_STORAGE_KEY, parseGuideMode, serializeGuideMode } from "@/lib/guide/guide-mode";
import { PAGE_HINTS, type PageHintKey } from "@/lib/guide/hints";
import { useTranslate } from "@/lib/i18n/locale-context";
import { Tx } from "./tx";

interface GuideMode {
  on: boolean;
  /** False until the saved choice has been read. */
  ready: boolean;
  setOn: (on: boolean) => void;
}

const GuideModeContext = createContext<GuideMode>({ on: false, ready: false, setOn: () => {} });

export const useGuideMode = () => useContext(GuideModeContext);

/** Holds the guide's On/Off choice for every page. Off on the server and first paint; other open tabs stay in step. */
export function GuideModeProvider({ children }: { children: ReactNode }) {
  const [on, setOnState] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved choice exists only in the browser
      setOnState(parseGuideMode(localStorage.getItem(GUIDE_MODE_STORAGE_KEY)));
    } catch {
      // Storage is blocked: the guide still works, for this page visit only.
    }
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      // key is null when the whole storage was cleared.
      if (e.key === GUIDE_MODE_STORAGE_KEY || e.key === null) setOnState(parseGuideMode(e.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setOn = useCallback((next: boolean) => {
    setOnState(next);
    try {
      localStorage.setItem(GUIDE_MODE_STORAGE_KEY, serializeGuideMode(next));
    } catch {
      // As above.
    }
  }, []);

  const value = useMemo(() => ({ on, ready, setOn }), [on, ready, setOn]);
  return <GuideModeContext.Provider value={value}>{children}</GuideModeContext.Provider>;
}

/** The one On/Off switch for the guide, in the top bar of every page. Below xl the word sits above the slider, to fit a phone. */
export function GuideToggle() {
  const { on, ready, setOn } = useGuideMode();
  const tl = useTranslate();
  const label = tl(on ? "Guide: On" : "Guide: Off");
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={tl(on ? "Hide the step-by-step help" : "Show step-by-step help on each page")}
      disabled={!ready}
      onClick={() => setOn(!on)}
      className="no-print inline-flex h-11 min-w-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md px-1 text-xs font-medium text-ink hover:bg-surface-subtle disabled:opacity-60 xl:h-10 xl:flex-row xl:gap-2 xl:px-2 xl:text-sm"
    >
      <span className="leading-none xl:hidden">{tl("Guide")}</span>
      <span aria-hidden="true" className={`relative inline-block h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-success" : "bg-muted/60"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? "start-[1.125rem]" : "start-0.5"}`} />
      </span>
      <span className="hidden whitespace-nowrap xl:inline">{label}</span>
    </button>
  );
}

const never = () => () => {};
/**
 * On, for a part of the page that may arrive after the choice was read. While React takes over such a part it must
 * show what the server sent (Off), or React throws the part away and builds it again.
 */
function useGuideOnHere(): boolean {
  const { on } = useGuideMode();
  const taken = useSyncExternalStore(never, () => true, () => false);
  return on && taken;
}

/** A short how-to note, shown only while the guide is On. */
export function GuideHint({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  if (!useGuideOnHere()) return null;
  return (
    <aside className={`no-print flex gap-3 rounded-lg border border-success/40 bg-success-soft px-3 py-2.5 text-start text-sm text-ink sm:px-4 ${className}`}>
      <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success text-xs font-bold text-white">i</span>
      <div className="min-w-0 flex-1">
        <p className="font-medium"><Tx>{title}</Tx></p>
        <div className="mt-1">{children}</div>
      </div>
    </aside>
  );
}

/** The opposite: for a folded explanation that the hint already gives while the guide is On. */
export function WhenGuideOff({ children }: { children: ReactNode }) {
  return useGuideOnHere() ? null : children;
}

/** Numbered steps for a GuideHint, each naming the button to press. */
export function GuideSteps({ steps }: { steps: string[] }) {
  return (
    <ol className="list-decimal space-y-1 ps-5">
      {steps.map((step) => (
        <li key={step}><Tx>{step}</Tx></li>
      ))}
    </ol>
  );
}

/** The numbered steps for one work page. */
export function PageHint({ page, className }: { page: PageHintKey; className?: string }) {
  const { title, steps } = PAGE_HINTS[page];
  return (
    <GuideHint title={title} className={className}>
      <GuideSteps steps={steps} />
    </GuideHint>
  );
}
