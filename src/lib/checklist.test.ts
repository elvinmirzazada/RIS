import { describe, expect, it } from "vitest";
import { buildChecklist, validateAnswers, type CheckDef } from "./checklist";

const names = (checks: CheckDef[]) => checks.map((c) => c.name);

function fullAnswers(checks: CheckDef[]) {
  return Object.fromEntries(checks.map((c) => [c.name, c.options[0].value]));
}

describe("buildChecklist", () => {
  it("builds the minimal list without size, colour or parts", () => {
    const checks = buildChecklist({ size: null, colour: null, expectedParts: [] });
    expect(names(checks)).toEqual(["style_match", "brand_label", "care_label", "tags", "worn", "condition"]);
  });

  it("adds size, colour and parts in table order with filled-in labels", () => {
    const checks = buildChecklist({ size: "M", colour: "Navy", expectedParts: ["belt", "hood"] });
    expect(names(checks)).toEqual([
      "style_match", "colour_match", "size_match", "brand_label", "care_label", "tags",
      "part:belt", "part:hood", "worn", "condition",
    ]);
    expect(checks.find((c) => c.name === "size_match")?.label).toBe("Size label says M?");
    expect(checks.find((c) => c.name === "colour_match")?.label).toBe("Colour is Navy?");
    expect(checks.find((c) => c.name === "size_match")?.options.map((o) => o.value)).toEqual(["yes", "no", "no_label"]);
  });

  it("ignores blank, non-string and duplicate parts, and a non-array value", () => {
    const checks = buildChecklist({ size: null, colour: null, expectedParts: [" belt ", "", "  ", 3, null, "belt"] });
    expect(names(checks).filter((n) => n.startsWith("part:"))).toEqual(["part:belt"]);
    expect(names(buildChecklist({ size: null, colour: null, expectedParts: { a: 1 } }))).not.toContain("part:a");
  });

  it("treats blank size and colour as absent", () => {
    const checks = buildChecklist({ size: "  ", colour: "", expectedParts: [] });
    expect(names(checks)).not.toContain("size_match");
    expect(names(checks)).not.toContain("colour_match");
  });
});

describe("validateAnswers", () => {
  const checks = buildChecklist({ size: "M", colour: "Red", expectedParts: ["belt"] });

  it("passes when everything is answered, in checklist order", () => {
    const r = validateAnswers(checks, { ...fullAnswers(checks) }, []);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.answers.map((a) => a.checkName)).toEqual(names(checks));
      expect(r.answers.find((a) => a.checkName === "condition")?.result).toBe("no_flaws");
    }
  });

  it("names a missing check", () => {
    const a = fullAnswers(checks);
    delete a.tags;
    const r = validateAnswers(checks, a, []);
    expect(r).toMatchObject({ ok: false, missing: ["tags"] });
  });

  it("rejects an invalid option", () => {
    const r = validateAnswers(checks, { ...fullAnswers(checks), style_match: "maybe" }, []);
    expect(r).toMatchObject({ ok: false, missing: ["style_match"] });
  });

  it("rejects an unknown key", () => {
    const r = validateAnswers(checks, { ...fullAnswers(checks), bogus: "yes" }, []);
    expect(r.ok).toBe(false);
  });

  it("requires a flaw when condition is not no_flaws", () => {
    const r = validateAnswers(checks, { ...fullAnswers(checks), condition: "minor_flaw" }, []);
    expect(r).toMatchObject({ ok: false, missing: ["flaws"] });
  });

  it("refuses flaws when condition is no_flaws", () => {
    const r = validateAnswers(checks, fullAnswers(checks), ["stain"]);
    expect(r).toMatchObject({ ok: false, missing: ["flaws"] });
  });

  it("refuses an unknown flaw", () => {
    const r = validateAnswers(checks, { ...fullAnswers(checks), condition: "minor_flaw" }, ["melted"]);
    expect(r).toMatchObject({ ok: false, missing: ["flaws"] });
  });

  it("outputs flaws sorted and comma-joined", () => {
    const r = validateAnswers(checks, { ...fullAnswers(checks), condition: "not_sellable" }, ["stain", "hole_or_tear", "stain"]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.answers.at(-1)).toEqual({ checkName: "flaws", result: "hole_or_tear,stain" });
  });
});
