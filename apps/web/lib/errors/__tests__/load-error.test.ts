import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyLoadFailure, failureFromDigest, loaded, loadError } from "../load-error";

const TIMEOUT = { code: "57014", message: "canceling statement due to statement timeout" };
afterEach(() => vi.restoreAllMocks());

describe("classifyLoadFailure", () => {
  it("recognises a timeout, with or without a body", () => {
    expect(classifyLoadFailure({ error: TIMEOUT, status: 500 })).toBe("timeout");
    expect(classifyLoadFailure({ error: { message: "" }, status: 500 })).toBe("timeout");
    expect(classifyLoadFailure({ error: { code: "PGRST003", message: "Timed out acquiring connection" }, status: 504 })).toBe("timeout");
  });

  it("recognises a dropped or refused connection", () => {
    expect(classifyLoadFailure({ error: { message: "TypeError: fetch failed" }, status: 0 })).toBe("connection");
    expect(classifyLoadFailure({ error: { code: "53300", message: "too many connections" }, status: 503 })).toBe("connection");
    expect(classifyLoadFailure({ error: { code: "PGRST002", message: "schema cache" }, status: 503 })).toBe("connection");
  });

  it("leaves lasting errors and good reads alone", () => {
    expect(classifyLoadFailure({ error: null, status: 200 })).toBeNull();
    expect(classifyLoadFailure({ error: { code: "42703", message: "column x does not exist" }, status: 400 })).toBeNull();
    expect(classifyLoadFailure({ error: { code: "42501", message: "permission denied" }, status: 403 })).toBeNull();
    expect(classifyLoadFailure({ error: { message: "" }, status: 404 })).toBeNull();
  });
});

describe("loaded", () => {
  it("returns a good read unchanged", async () => {
    const result = { data: [1], error: null, status: 200 };
    expect(await loaded(Promise.resolve(result), "x")).toBe(result);
  });

  it("throws on a timeout, naming what failed and carrying the cause to the error screen", async () => {
    const error = await loaded(Promise.resolve({ data: null, error: TIMEOUT, status: 500 }), "the punch list").catch((e) => e);
    expect(error.message).toMatch(/^Could not load the punch list: /);
    expect(failureFromDigest(error.digest)).toBe("timeout");
  });

  it("logs a lasting error and still returns it, so a missing optional column does not break the page", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = { data: null, error: { code: "42703", message: "column x does not exist" }, status: 400 };
    expect(await loaded(Promise.resolve(result), "x")).toBe(result);
    expect(log).toHaveBeenCalled();
  });
});

it("reads no cause from an ordinary Next digest", () => {
  expect(failureFromDigest("2395177009")).toBeNull();
  expect(failureFromDigest(undefined)).toBeNull();
  expect((loadError("x", { error: { code: "42501", message: "no" } }) as { digest?: string }).digest).toBeUndefined();
});
