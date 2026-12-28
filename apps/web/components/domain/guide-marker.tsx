import type { GuideProcessKey } from "@/lib/guide/processes";

/** Tells the step-by-step guide (WorkGuide, in the app shell) which process this page shows and where it stands. */
export function GuideMarker({ process, step, skip = [] }: { process: GuideProcessKey; step: string | null; skip?: string[] }) {
  if (!step) return null;
  return <span hidden data-guide-process={process} data-guide-step={step} data-guide-skip={skip.join(",")} />;
}
