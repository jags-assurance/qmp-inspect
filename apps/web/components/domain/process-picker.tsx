"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useTranslate } from "@/lib/i18n/locale-context";
import { Tx } from "./tx";

/** "What do you want to do?": choosing a process shows its steps straight away. */
export function ProcessPicker({ value, options }: { value: string; options: { key: string; label: string; href: string }[] }) {
  const router = useRouter();
  const tl = useTranslate();
  const [pending, start] = useTransition();
  return (
    <label className="block">
      <span className="block text-lg font-semibold text-ink"><Tx>What do you want to do?</Tx></span>
      <select
        key={value}
        defaultValue={value}
        aria-busy={pending}
        onChange={(e) => {
          const to = options.find((o) => o.key === e.target.value);
          if (to) start(() => router.push(to.href, { scroll: false }));
        }}
        className="mt-2 min-h-12 w-full max-w-xl rounded-md border-2 border-burgundy bg-surface px-3 text-base font-medium text-ink outline-none focus:ring-2 focus:ring-gold"
      >
        {options.map((o, i) => (
          <option key={o.key} value={o.key}>{`${i + 1}. ${tl(o.label)}`}</option>
        ))}
      </select>
    </label>
  );
}
