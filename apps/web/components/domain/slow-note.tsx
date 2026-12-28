"use client";

import { useEffect, useState } from "react";
import { Tx } from "./tx";

/** For work that can take a while: says after two seconds that it is still running and counts the time. */
export function SlowNote({ active, text }: { active: boolean; text: string }) {
  return active ? <Running text={text} /> : null;
}

function Running({ text }: { text: string }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  if (seconds < 2) return null;
  return (
    <div className="mt-3 max-w-xl text-sm text-ink">
      <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-border">
        <div className="h-full w-1/3 animate-pulse rounded-full bg-success" />
      </div>
      <p className="mt-1.5">
        <span role="status"><Tx>{text}</Tx> <Tx>Keep this page open.</Tx></span>{" "}
        <span aria-hidden="true" className="text-muted">{seconds} s</span>
      </p>
    </div>
  );
}
