import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formData } from "@/lib/test-utils/mock-supabase";

const m = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  checkThrottle: vi.fn(async () => ({ blocked: false })),
  recordAttempt: vi.fn(async () => undefined),
  clearAttempts: vi.fn(async () => undefined),
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ auth: { verifyOtp: m.verifyOtp } }) }));
vi.mock("../throttle", () => ({ checkThrottle: m.checkThrottle, recordAttempt: m.recordAttempt, clearAttempts: m.clearAttempts }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));

import { verifyResetCodeAction } from "../actions";
import { normaliseEmailCode } from "../email-code";

const send = (email: string, code: string) => verifyResetCodeAction({ error: null }, formData({ email, code }));

describe("password reset code", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.checkThrottle.mockResolvedValue({ blocked: false });
  });

  it("accepts 6 to 10 digits, with spaces or dashes", () => {
    expect(normaliseEmailCode(" 123 456 ")).toBe("123456");
    expect(normaliseEmailCode("1234-5678")).toBe("12345678");
    for (const bad of ["", "12345", "12345678901", "12a456", null]) expect(normaliseEmailCode(bad)).toBeNull();
  });

  it("opens the new password page for a right code", async () => {
    m.verifyOtp.mockResolvedValue({ data: { session: {} }, error: null });
    await expect(send("a@x.test", "123 456")).rejects.toThrow("redirect:/reset-password");
    expect(m.verifyOtp).toHaveBeenCalledWith({ email: "a@x.test", token: "123456", type: "recovery" });
  });

  it("counts a wrong code under its own key, so the password sign-in is not locked", async () => {
    m.verifyOtp.mockResolvedValue({ data: { session: null }, error: { status: 403, message: "expired" } });
    expect((await send("a@x.test", "123456")).error).toMatch(/wrong or has expired/);
    expect(m.recordAttempt).toHaveBeenCalledWith("signin", "reset-code:a@x.test");
  });

  it("does not check a code after too many attempts, and does not count an outage", async () => {
    m.checkThrottle.mockResolvedValueOnce({ blocked: true });
    expect((await send("a@x.test", "123456")).error).toMatch(/Too many attempts/);
    expect(m.verifyOtp).not.toHaveBeenCalled();
    m.verifyOtp.mockResolvedValue({ data: null, error: { status: 503, message: "down" } });
    expect((await send("a@x.test", "123456")).error).toMatch(/temporarily unavailable/);
    expect(m.recordAttempt).not.toHaveBeenCalled();
  });

  it("the email shows the code and has no one-time link a mail scanner could use up", () => {
    const html = readFileSync(resolve(process.cwd(), "../../supabase/templates/recovery.html"), "utf8");
    expect(html).toContain("{{ .Token }}");
    expect(html).not.toContain("ConfirmationURL");
  });
});
