import { describe, expect, it } from "vitest";
import { bumpRevisionIfIssued } from "../revisions";

/** Answers the one read of the ITP. Any later read or write fails the test. */
const db = (itp: Record<string, unknown>) =>
  ({
    from: (table: string) => {
      if (table !== "itps") throw new Error(`unexpected read of ${table}`);
      const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: itp }) };
      return q;
    },
  }) as unknown as Parameters<typeof bumpRevisionIfIssued>[0];

const itp = { id: "i", status: "approved", revision: 1, revision_needs_approval: false };

describe("the reason for a change to an issued ITP", () => {
  it("is needed for the change that opens a revision", async () => {
    expect((await bumpRevisionIfIssued(db(itp), "i", "Edited", "u", false)).error).toMatch(/needs a reason/);
  });
  it("is not asked again while that revision is open, nor on a draft", async () => {
    expect(await bumpRevisionIfIssued(db({ ...itp, revision_needs_approval: true }), "i", "Edited", "u", false)).toEqual({ bumped: false, error: null });
    expect(await bumpRevisionIfIssued(db({ ...itp, status: "draft" }), "i", "Edited", "u", false)).toEqual({ bumped: false, error: null });
  });
});
