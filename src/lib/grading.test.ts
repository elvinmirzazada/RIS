import { describe, expect, it } from "vitest";
import { gradeItem } from "./grading";

const base: Record<string, string> = {
  style_match: "yes",
  colour_match: "yes",
  size_match: "yes",
  brand_label: "present",
  care_label: "present",
  tags: "attached",
  "part:belt": "present",
  worn: "no",
  condition: "no_flaws",
};

function grade(overrides: Record<string, string> = {}, hasProduct = true) {
  const merged = { ...base, ...overrides };
  return gradeItem({ hasProduct, answers: Object.entries(merged).map(([checkName, result]) => ({ checkName, result })) });
}

describe("gradeItem", () => {
  it("gives A with no reasons when nothing matches", () => {
    expect(grade()).toEqual({ grade: "A", reasons: [] });
  });

  it.each([
    [{ style_match: "no" }, "Style does not match the catalog"],
    [{ colour_match: "no" }, "Colour does not match"],
    [{ size_match: "no" }, "Size label does not match"],
  ])("gives X for %j", (o, reason) => {
    expect(grade(o)).toEqual({ grade: "X", reasons: [reason] });
  });

  it("gives X without a product", () => {
    expect(gradeItem({ hasProduct: false, answers: [] })).toEqual({ grade: "X", reasons: ["No catalog match"] });
    expect(grade({}, false).grade).toBe("X");
  });

  it("gives X when the checklist has no answers", () => {
    expect(gradeItem({ hasProduct: true, answers: [] })).toEqual({ grade: "X", reasons: ["Checklist not completed"] });
  });

  it("gives D for not sellable", () => {
    expect(grade({ condition: "not_sellable" })).toEqual({ grade: "D", reasons: ["Not sellable"] });
  });

  it.each([
    [{ condition: "needs_cleaning_or_repair" }, "Needs cleaning or repair"],
    [{ "part:belt": "missing" }, "Belt missing"],
    [{ care_label: "missing" }, "Care label missing"],
    [{ brand_label: "missing" }, "Brand label missing"],
  ])("gives C for %j", (o, reason) => {
    expect(grade(o)).toEqual({ grade: "C", reasons: [reason] });
  });

  it.each([
    [{ condition: "minor_flaw" }, "Minor flaw"],
    [{ tags: "removed" }, "Hang tags removed"],
    [{ worn: "yes" }, "Signs of wear or washing"],
    [{ size_match: "no_label" }, "Size label missing"],
  ])("gives B for %j", (o, reason) => {
    expect(grade(o)).toEqual({ grade: "B", reasons: [reason] });
  });

  it("lets the worst rule win and lists only its reasons", () => {
    expect(grade({ condition: "not_sellable", style_match: "no" })).toEqual({
      grade: "X",
      reasons: ["Style does not match the catalog"],
    });
    expect(grade({ condition: "minor_flaw", "part:belt": "missing", tags: "removed" })).toEqual({
      grade: "C",
      reasons: ["Belt missing"],
    });
    expect(grade({ condition: "not_sellable", care_label: "missing" }).grade).toBe("D");
  });

  it("lists several reasons in checklist order", () => {
    expect(grade({ condition: "needs_cleaning_or_repair", "part:belt": "missing", brand_label: "missing", care_label: "missing" }).reasons).toEqual([
      "Brand label missing",
      "Care label missing",
      "Belt missing",
      "Needs cleaning or repair",
    ]);
    expect(grade({ condition: "minor_flaw", worn: "yes", tags: "removed", size_match: "no_label" }).reasons).toEqual([
      "Size label missing",
      "Hang tags removed",
      "Signs of wear or washing",
      "Minor flaw",
    ]);
    expect(grade({ style_match: "no", colour_match: "no", size_match: "no" }).reasons).toEqual([
      "Style does not match the catalog",
      "Colour does not match",
      "Size label does not match",
    ]);
  });

  it("ignores unknown answers and missing optional checks", () => {
    expect(gradeItem({ hasProduct: true, answers: [{ checkName: "mystery", result: "??" }] })).toEqual({ grade: "A", reasons: [] });
  });
});
