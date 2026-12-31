import { describe, expect, it } from "vitest";
import { peopleLosingAccess, peopleRegainingAccess } from "../party-people-access";

const party = (id: string, user: string | null, members: string[] = [], is_active = true, party_type = "main_contractor") => ({
  id,
  user_id: user,
  party_type,
  is_active,
  project_party_members: members.map((user_id) => ({ user_id })),
});

describe("access of a company's people", () => {
  it("removes the main contact and every added member", () => {
    expect(peopleLosingAccess([party("a", "u1", ["u1", "u2"], false)], ["a"], new Set()).sort()).toEqual(["u1", "u2"]);
  });

  it("keeps people who are on another active company of the project", () => {
    const parties = [party("a", "u1", ["u2", "u3"], false), party("b", "u2"), party("c", "u9", ["u3"])];
    expect(peopleLosingAccess(parties, ["a"], new Set())).toEqual(["u1"]);
  });

  it("does not count an inactive company as a reason to keep access", () => {
    expect(peopleLosingAccess([party("a", "u1", [], false), party("b", "u1", [], false)], ["a"], new Set())).toEqual(["u1"]);
  });

  it("never touches JAGS staff", () => {
    expect(peopleLosingAccess([party("a", "s1", ["u2"], false)], ["a"], new Set(["s1"]))).toEqual(["u2"]);
    expect(peopleRegainingAccess([party("a", "s1", ["u2"])], ["a"], new Set(["s1"]))).toEqual([{ user_id: "u2", party_type: "main_contractor" }]);
  });

  it("gives access back once per person, with the company's type", () => {
    expect(peopleRegainingAccess([party("a", "u1", ["u1", "u2"], true, "client"), party("b", "u5")], ["a"], new Set())).toEqual([
      { user_id: "u1", party_type: "client" },
      { user_id: "u2", party_type: "client" },
    ]);
  });
});
