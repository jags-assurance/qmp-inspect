import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Tx } from "./tx";

/** Says why something cannot be done yet, who has to act first and what to do. Use it instead of a bare disabled button. */
export function BlockedReason({
  title = "Not available yet",
  reason,
  waitingOn,
  nextStep,
  action,
  className,
}: {
  title?: string;
  reason: ReactNode;
  waitingOn?: ReactNode;
  nextStep?: ReactNode;
  /** A link or button that takes the reader to the next step. */
  action?: ReactNode;
  className?: string;
}) {
  const text = (value: ReactNode) => (typeof value === "string" ? <Tx>{value}</Tx> : value);
  return (
    <div role="status" className={cn("rounded-md border border-warning/50 bg-warning/10 px-4 py-3 text-start text-sm text-ink", className)}>
      <p className="font-medium"><Tx>{title}</Tx></p>
      <p className="mt-0.5">{text(reason)}</p>
      {waitingOn && <p className="mt-1"><span className="font-medium"><Tx>Waiting for:</Tx></span> {text(waitingOn)}</p>}
      {nextStep && <p className="mt-1"><span className="font-medium"><Tx>What to do:</Tx></span> {text(nextStep)}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
