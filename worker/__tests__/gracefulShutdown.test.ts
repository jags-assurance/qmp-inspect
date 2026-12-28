import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Imports the real index.ts with its collaborators mocked, so this covers the signal wiring itself.
const h = vi.hoisted(() => ({
  claim: vi.fn(),
  render: vi.fn(),
  closeBrowser: vi.fn(async () => undefined),
  markCompleted: vi.fn(async () => undefined),
  launch: vi.fn(),
}));

vi.mock("dotenv/config", () => ({}));
vi.mock("puppeteer", () => ({ default: { launch: h.launch } }));
vi.mock("../src/supabase", () => ({
  supabase: { from: () => ({ select: () => ({ limit: async () => ({ error: null }) }) }), rpc: async () => ({ data: false, error: null }) },
}));
vi.mock("../src/browserPool", () => ({ closeSharedBrowser: h.closeBrowser }));
vi.mock("../src/jobs/queue", () => ({
  jobsTable: () => ({ select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }) }) }),
  claimNextPendingJob: h.claim,
  markCompleted: h.markCompleted,
  markFailed: vi.fn(async () => false),
  markRetry: vi.fn(async () => true),
  reclaimOrphanedJobs: vi.fn(async () => undefined),
  touchStartedAt: vi.fn(async () => undefined),
}));
vi.mock("../src/jobs/jobFailureAlert", () => ({ alertPermanentJobFailure: vi.fn(), sweepUnnotifiedFailedJobs: vi.fn(async () => undefined) }));
vi.mock("../src/automation", () => ({ runAutomationSweep: vi.fn(async () => undefined) }));
vi.mock("../src/signoffSweepClient", () => ({ runSignoffAutomationSweep: vi.fn(async () => undefined) }));
vi.mock("../src/emailOutbox", () => ({ sweepNotificationOutbox: vi.fn(async () => undefined), sweepTransmittalOutbox: vi.fn(async () => undefined) }));
vi.mock("../src/retention", () => ({ runRetentionSweep: vi.fn(async () => undefined) }));
vi.mock("../src/notificationRetention", () => ({ runNotificationRetentionSweep: vi.fn(async () => undefined) }));
vi.mock("../src/orphanPhotos", () => ({ runOrphanPhotoSweep: vi.fn(async () => undefined) }));
vi.mock("../src/jobs/renderItpPdf", () => ({ renderItpPdf: h.render }));
vi.mock("../src/jobs/generateMonthlyReportPack", () => ({ generateMonthlyReportPack: vi.fn() }));
vi.mock("../src/jobs/generateWeeklyReportPack", () => ({ generateWeeklyReportPack: vi.fn() }));
vi.mock("../src/jobs/renderInspectionReportPdf", () => ({ renderInspectionReportPdf: vi.fn() }));
vi.mock("../src/jobs/renderFatReportPdf", () => ({ renderFatReportPdf: vi.fn() }));
vi.mock("../src/jobs/renderPortfolioSummaryPdf", () => ({ renderPortfolioSummaryPdf: vi.fn() }));
vi.mock("../src/jobs/renderNcrPdf", () => ({ renderNcrPdf: vi.fn() }));
vi.mock("../src/jobs/renderIrnPdf", () => ({ renderIrnPdf: vi.fn() }));
vi.mock("../src/jobs/renderHandoverCertificatePdf", () => ({ renderHandoverCertificatePdf: vi.fn() }));
vi.mock("../src/jobs/renderDataBookPdf", () => ({ renderDataBookPdf: vi.fn() }));
vi.mock("../src/jobs/renderNcrCloseoutPdf", () => ({ renderNcrCloseoutPdf: vi.fn() }));
vi.mock("../src/jobs/renderAuditTrailPdf", () => ({ renderAuditTrailPdf: vi.fn() }));

const JOB = { id: "job-1", job_type: "render_itp_pdf", payload: {}, attempts: 1, status: "processing", created_at: "2026-01-01T00:00:00Z" };
const GRACE_MS = 25_000;

// Loading the real index.ts takes about 4 s on its own; the default 5 s limit fails on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

let exit: ReturnType<typeof vi.fn>;
let signals: Record<string, () => void>;

async function startWorker() {
  vi.spyOn(process, "on").mockImplementation(((event: string, fn: () => void) => {
    signals[event] = fn;
    return process;
  }) as never);
  await import("../src/index");
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.stubEnv("SENTRY_DSN", "");
  signals = {};
  exit = vi.fn();
  vi.spyOn(process, "exit").mockImplementation(exit as never);
  for (const m of ["log", "warn", "error"] as const) vi.spyOn(console, m).mockImplementation(() => undefined);
  h.claim.mockResolvedValue(null);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("worker shutdown", () => {
  it("lets a running job finish before closing the browser and exiting, and claims nothing new", async () => {
    let finish!: (v: { resultStoragePath: string }) => void;
    h.render.mockReturnValue(new Promise((r) => (finish = r)));
    h.claim.mockResolvedValueOnce(JOB);
    await startWorker();
    expect(h.render).toHaveBeenCalledTimes(1);
    const claims = h.claim.mock.calls.length;

    signals.SIGTERM();
    signals.SIGTERM(); // a repeated signal does not cut the wait short
    await vi.advanceTimersByTimeAsync(10_000);
    expect(h.closeBrowser).not.toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();

    finish({ resultStoragePath: "a.pdf" });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.markCompleted).toHaveBeenCalledWith("job-1", "a.pdf");
    expect(h.markCompleted.mock.invocationCallOrder[0]).toBeLessThan(h.closeBrowser.mock.invocationCallOrder[0]);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
    expect(h.claim).toHaveBeenCalledTimes(claims);
  });

  it("gives up on a job that outlasts the grace period", async () => {
    h.render.mockReturnValue(new Promise(() => undefined));
    h.claim.mockResolvedValueOnce(JOB);
    await startWorker();
    signals.SIGTERM();
    await vi.advanceTimersByTimeAsync(GRACE_MS - 1);
    expect(exit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it("finishes a job whose claim was still in progress when the signal arrived", async () => {
    let claimed!: (v: typeof JOB) => void;
    h.claim.mockReturnValueOnce(new Promise((r) => (claimed = r)));
    h.render.mockResolvedValue({ resultStoragePath: "b.pdf" });
    await startWorker();
    signals.SIGTERM();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(exit).not.toHaveBeenCalled();
    claimed(JOB);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.markCompleted).toHaveBeenCalledWith("job-1", "b.pdf");
    expect(exit).toHaveBeenCalledWith(0);
  });

  it("exits straight away when idle", async () => {
    await startWorker();
    signals.SIGTERM();
    await vi.advanceTimersByTimeAsync(0);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it("stops Puppeteer from killing Chrome on the signal itself", async () => {
    h.launch.mockResolvedValue({ newPage: vi.fn(), on: vi.fn() });
    const pool = await vi.importActual<typeof import("../src/browserPool")>("../src/browserPool");
    await pool.getSharedBrowser();
    expect(h.launch).toHaveBeenCalledWith(expect.objectContaining({ handleSIGTERM: false, handleSIGINT: false }));
  });
});
