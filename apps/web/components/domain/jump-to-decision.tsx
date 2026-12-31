"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const TRIES = 40;

/**
 * A "please approve" email opens its record with `do=decide`: this brings the decision box (marked `data-decide`)
 * into view and outlines it for a few seconds. Nothing is decided by the link itself; the person still presses the button.
 */
export function JumpToDecision() {
  const pathname = usePathname();
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("do") !== "decide") return;
    let tries = 0;
    let shown: HTMLElement | null = null;
    let off: number | undefined;
    // The box can arrive after the page itself, so look for it for a few seconds.
    const timer = window.setInterval(() => {
      const box = [...document.querySelectorAll<HTMLElement>("[data-decide]")].find((el) => el.closest("details:not([open])") || el.offsetParent);
      if (!box && ++tries < TRIES) return;
      window.clearInterval(timer);
      // Once is enough: a reload or Back must not jump again.
      url.searchParams.delete("do");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      if (!box) return;
      for (let d = box.closest("details"); d; d = d.parentElement?.closest("details") ?? null) d.open = true;
      const r = box.getBoundingClientRect();
      if (r.top < 80 || r.bottom > window.innerHeight) box.scrollIntoView({ block: r.height > window.innerHeight * 0.7 ? "start" : "center" });
      shown = box;
      box.classList.add("decide-highlight");
      off = window.setTimeout(() => box.classList.remove("decide-highlight"), 6000);
    }, 150);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(off);
      shown?.classList.remove("decide-highlight");
    };
  }, [pathname]);
  return null;
}
