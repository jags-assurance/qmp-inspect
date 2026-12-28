import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import type { DataBookReadiness } from "@/lib/databook/readiness";
import { MoreDetails } from "@/components/domain/more-details";
import { T } from "@/components/domain/t";

function ProgressBar({ percentage, tone }: { percentage: number; tone: "success" | "warning" }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted/15">
      <div
        className={cn("h-full rounded-full transition-all", tone === "success" ? "bg-success" : "bg-gold")}
        style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
      />
    </div>
  );
}

function CategoryRow({ label, ready, total, percentage }: { label: string; ready: number; total: number; percentage: number }) {
  // Real gap found live: total===0 computes as percentage 100 (nothing outstanding, so it doesn't
  // block compilation — see readiness.ts's own doc comment, that gating logic is correct and
  // unchanged), but showing a plain "100%" success badge when there are literally zero ITPs/NCRs/
  // etc. on the project reads as "fully verified" when really nothing has happened yet. Distinguish
  // the two in the DISPLAY only: an empty category shows a neutral "No items yet" instead.
  const isEmpty = total === 0;
  const badgeTone: "success" | "warning" | "neutral" = isEmpty ? "neutral" : percentage === 100 ? "success" : "warning";
  const barTone: "success" | "warning" = !isEmpty && percentage === 100 ? "success" : "warning";
  return (
    <div className="border-b border-border py-3 last:border-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex items-center gap-2 text-sm text-ink"><span aria-hidden="true" className={isEmpty ? "text-muted" : percentage === 100 ? "text-success" : "text-warning"}>{isEmpty ? "–" : percentage === 100 ? "✓" : "!"}</span>{label}</span>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted">
            {ready}/{total}
          </span>
          <Badge tone={badgeTone}>{isEmpty ? "No items yet" : `${percentage}%`}</Badge>
        </div>
      </div>
      <div className="mt-2">
        <ProgressBar percentage={percentage} tone={barTone} />
      </div>
    </div>
  );
}

export function ReadinessPanel({ readiness }: { readiness: DataBookReadiness }) {
  // Same "empty ≠ verified" distinction as CategoryRow, applied to the overall summary — every
  // gating category having zero items (a brand-new project) shouldn't read as a confident "100%
  // overall" success badge.
  const nothingProvisionedYet = [
    readiness.itps,
    readiness.inspectionRecords,
    readiness.checklists,
    readiness.calibrationRegister,
    readiness.welderRegister,
    readiness.personnelRegister,
    readiness.materialRegister,
    readiness.standaloneAssignments,
    readiness.ncrs,
    readiness.activitiesExecuted,
    readiness.holdPoints,
  ].every((c) => c.total === 0);
  const overallTone = nothingProvisionedYet ? "neutral" : readiness.overallPercentage === 100 ? "success" : "warning";
  return (
    <div className="rounded-lg border border-border bg-surface p-4 shadow-xs sm:p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-medium text-ink"><T>Compilation readiness</T></h2>
        <Badge tone={overallTone}>{nothingProvisionedYet ? "No data yet" : `${readiness.overallPercentage}% overall`}</Badge>
      </div>
      <div className="mt-2">
        <ProgressBar percentage={readiness.overallPercentage} tone={overallTone === "success" ? "success" : "warning"} />
      </div>

      <div className="mt-4">
        <CategoryRow {...readiness.itps} />
        <CategoryRow {...readiness.inspectionRecords} />
        <CategoryRow {...readiness.checklists} />
        <CategoryRow {...readiness.calibrationRegister} />
        <CategoryRow {...readiness.welderRegister} />
        <CategoryRow {...readiness.personnelRegister} />
        <CategoryRow {...readiness.materialRegister} />
        <CategoryRow {...readiness.standaloneAssignments} />
        <CategoryRow {...readiness.ncrs} />
        <CategoryRow {...readiness.activitiesExecuted} />
        <CategoryRow {...readiness.holdPoints} />
        <div className="flex items-center justify-between py-3">
          <span className="text-sm text-ink"><T>Open punch list items</T></span>
          <Badge tone={readiness.openPunchItems === 0 ? "success" : "danger"}>
            {readiness.openPunchItems} <T>open</T>
          </Badge>
        </div>
        <div className="flex items-center justify-between border-t border-border py-3">
          <span className="text-sm text-muted"><T>Handover certificate issued</T></span>
          <span className="text-xs text-muted">
            {readiness.handoverCertificate.ready}/{readiness.handoverCertificate.total} <T>— the outcome of compiling, not a precondition</T>
          </span>
        </div>
      </div>

      <MoreDetails label="How this is calculated">
        <p><T>Overall % = items provided ÷ items required across every category (handover certificate excluded).</T></p>
        {!readiness.isReady && (
          <p><T>Every category must reach 100% with zero open punch items to compile. A JAGS Admin can compile anyway with a documented override reason.</T></p>
        )}
      </MoreDetails>
    </div>
  );
}
