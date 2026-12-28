"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Tx } from "@/components/domain/tx";
import { FORM_SETTLED_EVENT, type FormSettled } from "@/lib/hooks/use-keep-form-values";
import { useFocusTrap } from "@/lib/hooks/use-focus-trap";
import { formSnapshot, isGuardedForm, leavesPage, saveButton } from "@/lib/forms-unsaved";

/** The parts of the browser's Navigation API used for the Back button (not in TypeScript's DOM types yet). */
interface TraverseEvent extends Event {
  navigationType: string;
  destination: { url: string; key: string };
}
interface NavigationApi extends EventTarget {
  traverseTo(key: string): unknown;
}

type Leave = () => void;

/**
 * One guard for every form in the app: when something typed has not been saved, leaving the page asks first, with
 * Save, Discard or Keep editing. Covers links, the browser's Back button (where the browser allows it) and closing or
 * reloading the tab (the browser shows its own question there). Mounted once in the app shell.
 */
export function UnsavedGuard() {
  const router = useRouter();
  const pathname = usePathname();
  const dirty = useRef(new Set<HTMLFormElement>());
  const before = useRef(new WeakMap<HTMLFormElement, string>());
  /** Where to go once the form being saved reports success. */
  const afterSave = useRef<{ form: HTMLFormElement; go: Leave } | null>(null);
  /** "Discard" was chosen: do not ask again on the way out. */
  const leaving = useRef(false);
  const [asking, setAsking] = useState<{ go: Leave; form: HTMLElement } | null>(null);

  // A new page: whatever was typed on the old one is gone or saved.
  useEffect(() => {
    dirty.current.clear();
    afterSave.current = null;
    leaving.current = false;
  }, [pathname]);

  useEffect(() => {
    const forms = dirty.current;
    const firstDirty = (): HTMLElement | null => {
      if (leaving.current) return null;
      for (const f of forms) if (!f.isConnected) forms.delete(f);
      // Screens that save as you go (a checklist) mark themselves instead of using a form.
      return forms.values().next().value ?? document.querySelector<HTMLElement>("[data-unsaved]");
    };
    const formOf = (e: Event) => {
      const t = e.target;
      if (!(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement)) return null;
      if (t instanceof HTMLInputElement && t.type === "search") return null;
      return t.form && isGuardedForm(t.form) ? t.form : null;
    };
    const onFocus = (e: Event) => {
      const form = formOf(e);
      if (form && !before.current.has(form)) before.current.set(form, formSnapshot(form));
    };
    const onEdit = (e: Event) => {
      const form = e.isTrusted ? formOf(e) : null;
      if (!form) return;
      if (before.current.get(form) === formSnapshot(form)) forms.delete(form);
      else forms.add(form);
    };
    const onSubmit = (e: Event) => {
      if (e.target instanceof HTMLFormElement) forms.delete(e.target);
    };
    const onSettled = (e: Event) => {
      const { form, ok } = (e as CustomEvent<FormSettled>).detail;
      const next = afterSave.current?.form === form ? afterSave.current : null;
      if (next) afterSave.current = null;
      if (!ok) {
        forms.add(form);
        return;
      }
      forms.delete(form);
      before.current.delete(form);
      next?.go();
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download") || !/^https?:$/.test(a.protocol)) return;
      const form = firstDirty();
      if (!form || !leavesPage(new URL(location.href), new URL(a.href))) return;
      e.preventDefault();
      e.stopPropagation();
      const { href } = a;
      setAsking({ form, go: () => (new URL(href).origin === location.origin ? router.push(href) : location.assign(href)) });
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (firstDirty()) e.preventDefault();
    };
    const navigation = (window as unknown as { navigation?: NavigationApi }).navigation;
    const onNavigate = (e: Event) => {
      const nav = e as TraverseEvent;
      if (nav.navigationType !== "traverse" || !nav.cancelable) return;
      const form = firstDirty();
      if (!form || (!leavesPage(new URL(location.href), new URL(nav.destination.url)) && !form.closest('[role="dialog"]'))) return;
      nav.preventDefault();
      const { key } = nav.destination;
      setAsking({ form, go: () => navigation?.traverseTo(key) });
    };

    window.addEventListener("focusin", onFocus);
    window.addEventListener("input", onEdit);
    window.addEventListener("change", onEdit);
    window.addEventListener("submit", onSubmit);
    window.addEventListener(FORM_SETTLED_EVENT, onSettled);
    window.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    navigation?.addEventListener("navigate", onNavigate);
    return () => {
      window.removeEventListener("focusin", onFocus);
      window.removeEventListener("input", onEdit);
      window.removeEventListener("change", onEdit);
      window.removeEventListener("submit", onSubmit);
      window.removeEventListener(FORM_SETTLED_EVENT, onSettled);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
      navigation?.removeEventListener("navigate", onNavigate);
    };
  }, [router]);

  if (!asking) return null;
  return (
    <LeaveDialog
      canSave={asking.form instanceof HTMLFormElement && saveButton(asking.form) !== null}
      onStay={() => setAsking(null)}
      onDiscard={() => {
        dirty.current.clear();
        leaving.current = true;
        // Same page, other tab: nothing resets the flag there, so let it lapse.
        setTimeout(() => (leaving.current = false), 5000);
        setAsking(null);
        asking.go();
      }}
      onSave={() => {
        const { form, go } = asking;
        setAsking(null);
        if (!(form instanceof HTMLFormElement)) return;
        const button = saveButton(form);
        // A missing required field: the browser points at it, and the person stays here.
        if (!button || !form.reportValidity()) return;
        afterSave.current = { form, go };
        form.requestSubmit(button);
      }}
    />
  );
}

function LeaveDialog({ canSave, onStay, onDiscard, onSave }: { canSave: boolean; onStay: () => void; onDiscard: () => void; onSave: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true, onStay);
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={onStay}>
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="unsaved-title"
        aria-describedby="unsaved-text"
        tabIndex={-1}
        className="w-full max-w-md rounded-lg bg-surface p-5 shadow-xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="unsaved-title" className="text-base font-semibold text-ink"><Tx>You have unsaved changes</Tx></h2>
        <p id="unsaved-text" className="mt-2 text-sm text-ink">
          {canSave ? <Tx>Save them before you leave this page?</Tx> : <Tx>This form is not finished. Go back to finish it, or discard what you typed.</Tx>}
        </p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onStay}><Tx>Keep editing</Tx></Button>
          <Button type="button" variant="outline" size="sm" onClick={onDiscard}><Tx>Discard</Tx></Button>
          {canSave && <Button type="button" size="sm" onClick={onSave}><Tx>Save</Tx></Button>}
        </div>
      </div>
    </div>,
    document.body
  );
}
