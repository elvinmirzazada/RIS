import { describe, expect, it } from "vitest";
import { SHOT_TYPES, requiredShots } from "./shots";

describe("requiredShots", () => {
  it("needs tag, front and back for a matched garment without flaws", () => {
    expect(requiredShots({ hasProduct: true, answers: [{ checkName: "condition", result: "no_flaws" }] })).toEqual(["tag_label", "front", "back"]);
  });

  it("adds the flaw close-up when a flaw was ticked", () => {
    expect(requiredShots({ hasProduct: true, answers: [{ checkName: "flaws", result: "odour,stain" }] })).toEqual(["tag_label", "front", "back", "flaw"]);
  });

  it("does not add it for an empty flaws answer", () => {
    expect(requiredShots({ hasProduct: true, answers: [{ checkName: "flaws", result: "" }] })).toEqual(["tag_label", "front", "back"]);
  });

  it("needs only front and back when unidentified", () => {
    expect(requiredShots({ hasProduct: false, answers: [] })).toEqual(["front", "back"]);
  });

  it("lists the shot types in order", () => {
    expect(SHOT_TYPES.map((s) => s.value)).toEqual(["tag_label", "front", "back", "flaw"]);
  });
});
