import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ unstable_isUnrecognizedActionError: (e: Error) => e.message === "old", unstable_rethrow: () => undefined }));
import { failedActionMessage, isPlainSuccess } from "../hooks/use-action-state";

describe("result of a button", () => {
  it("says it worked only when the form has nothing of its own to say", () => {
    expect(isPlainSuccess({ error: null }, {})).toBe(true);
    expect(isPlainSuccess({ error: null, done: true, fieldErrors: {} }, {})).toBe(true);
    expect(isPlainSuccess({ error: "No" }, {})).toBe(false);
    expect(isPlainSuccess({ error: null, message: "3 people notified" }, {})).toBe(false);
    expect(isPlainSuccess({ error: null, cancelled: true }, {})).toBe(false);
    const same = { error: null };
    expect(isPlainSuccess(same, same)).toBe(false);
  });
  it("explains a dropped connection and an old page", () => {
    expect(failedActionMessage(new Error("fetch failed"))).toMatch(/could not confirm/);
    expect(failedActionMessage(new Error("old"))).toMatch(/updated while this page was open/);
  });
});
