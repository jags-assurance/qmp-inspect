"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { GUIDE_MODE_STORAGE_KEY, parseGuideMode, serializeGuideMode } from "@/lib/guide/guide-mode";
import { PAGE_HINTS, type PageHintKey } from "@/lib/guide/hints";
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

/** The one On/Off switch for the guide. */
export function GuideToggle() {
  const { on, ready, setOn } = useGuideMode();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={!ready}
      onClick={() => setOn(!on)}
      className="no-print inline-flex min-h-8 items-center gap-2 text-sm font-medium text-ink disabled:opacity-60 [@media(pointer:coarse)]:min-h-11"
    >
      <span aria-hidden="true" className={`relative inline-block h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-success" : "bg-muted/40"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
      </span>
      {on ? <Tx>Guide: On</Tx> : <Tx>Guide: Off</Tx>}
    </button>
  );
}

/** A short how-to note, shown only while the guide is On. */
export function GuideHint({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  if (!useGuideMode().on) return null;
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
  return useGuideMode().on ? null : children;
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
