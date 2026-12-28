import { describe, expect, it } from "vitest";
import { GUIDE_MODE_STORAGE_KEY, parseGuideMode, serializeGuideMode } from "../guide-mode";

describe("guide mode", () => {
  it("is on only for the exact word on", () => {
    expect(parseGuideMode("on")).toBe(true);
    for (const raw of [null, undefined, "", "off", "ON", " on", "1", "true"]) expect(parseGuideMode(raw)).toBe(false);
  });
  it("reads back what it writes", () => {
    for (const on of [true, false]) expect(parseGuideMode(serializeGuideMode(on))).toBe(on);
    expect(GUIDE_MODE_STORAGE_KEY).toBe("qmp-guide-mode");
  });
});
