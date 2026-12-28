import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { emailButtonLabel, emailSubject } from "../render";

const core = (file: string, end?: string) => {
  const text = fs.readFileSync(path.resolve(__dirname, "../../../../..", file), "utf8").replace(/\r\n/g, "\n");
  const from = text.indexOf("const HTML_ESCAPES");
  return text
    .slice(from, end ? text.indexOf(end) : undefined)
    .replace(/^\s*\/\/ eslint-disable.*\n/gm, "")
    .trim();
};

describe("email design", () => {
  it("is the same in the web app and in the worker", () => {
    expect(core("worker/src/notificationEmail.ts", "/** Whether a pending notification outbox row")).toBe(core("apps/web/lib/notifications/render.ts"));
  });
  it("puts the record number in the subject once", () => {
    expect(emailSubject("NCR closed", "NCR-0007")).toBe("NCR closed: NCR-0007");
    expect(emailSubject("Your review is needed", "PROJ-ITP-012 — Concrete")).toBe("Your review is needed: PROJ-ITP-012");
    expect(emailSubject("Handover certificate HC-001 issued", "Data Book DB-001 is ready.")).toBe("Handover certificate HC-001 issued");
    expect(emailSubject("Correction requested", "Please fix the date")).toBe("Correction requested");
  });
  it("names what the button opens", () => {
    expect(emailButtonLabel("/inspect/itps/1?activity=2")).toBe("Open the ITP");
    expect(emailButtonLabel("/inspect/projects/1/punch-list?item=2")).toBe("Open the punch item");
    expect(emailButtonLabel("/inspect")).toBe("Open in JAGS Assurance");
  });
});
