"use client";

import { useState } from "react";
import { GUIDE_CHANGED_EVENT, GUIDE_PREF_KEY } from "@/lib/guide/pref";
import { Tx } from "@/components/domain/tx";

export function setGuidePref(on: boolean) {
  document.cookie = `${GUIDE_PREF_KEY}=${on ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  window.dispatchEvent(new CustomEvent(GUIDE_CHANGED_EVENT, { detail: on }));
}

/** The one On/Off switch for the step-by-step guide. Lives on the dashboard. */
export function GuideSwitch({ initialOn }: { initialOn: boolean }) {
  const [on, setOn] = useState(initialOn);
  return (
    <div className="no-print mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-surface px-4 py-2.5 shadow-xs">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby="guide-switch-label"
        onClick={() => {
          setOn(!on);
          setGuidePref(!on);
        }}
        className="inline-flex min-h-8 items-center gap-2 text-sm font-medium text-ink [@media(pointer:coarse)]:min-h-11"
      >
        <span aria-hidden="true" className={`relative inline-block h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-burgundy" : "bg-muted/40"}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
        </span>
        <span id="guide-switch-label"><Tx>Step-by-step guide</Tx></span>
        <span className="text-muted">{on ? <Tx>On</Tx> : <Tx>Off</Tx>}</span>
      </button>
      <span className="text-sm text-muted">
        {on ? <Tx>Open an ITP, inspection, NCR, punch list or Data Book to see your next step.</Tx> : <Tx>Turn it on to be shown the next button to press.</Tx>}
      </span>
    </div>
  );
}
