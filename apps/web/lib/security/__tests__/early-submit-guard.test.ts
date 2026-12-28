import { describe, expect, it, vi } from "vitest";
import { EARLY_SUBMIT_GUARD } from "../early-submit-guard";

type Attrs = Record<string, string>;
const element = (attrs: Attrs) => ({ hasAttribute: (n: string) => n in attrs, getAttribute: (n: string) => attrs[n] ?? null });

/** Runs the real inline script against a fake window and returns whether it cancelled the submit. */
function cancelled(form: Attrs, opts: { handled?: boolean; submitter?: Attrs } = {}): boolean {
  let listener: (e: unknown) => void = () => undefined;
  new Function("window", EARLY_SUBMIT_GUARD)({ addEventListener: (_: string, fn: typeof listener) => { listener = fn; } });
  const preventDefault = vi.fn();
  listener({ target: element(form), defaultPrevented: opts.handled ?? false, submitter: opts.submitter ? element(opts.submitter) : null, preventDefault });
  return preventDefault.mock.calls.length > 0;
}

describe("early submit guard", () => {
  it("stops a form React has not picked up yet, with or without method=post", () => {
    expect(cancelled({})).toBe(true);
    expect(cancelled({ method: "post" })).toBe(true);
  });

  it("leaves alone a handled submit, a real action and a filter form", () => {
    expect(cancelled({}, { handled: true })).toBe(false);
    expect(cancelled({ action: "/inspect" })).toBe(false);
    expect(cancelled({}, { submitter: { formaction: "/x" } })).toBe(false);
    expect(cancelled({ method: "GET" })).toBe(false);
  });
});
