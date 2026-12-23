export type CheckGroup = "style" | "size" | "label" | "parts" | "condition";
export type CheckOption = { value: string; label: string };
export type CheckDef = { name: string; group: CheckGroup; label: string; options: CheckOption[] };

export const CONDITION_CHECK = "condition";
export const FLAWS_CHECK = "flaws";
export const NO_FLAWS = "no_flaws";
export const PART_PREFIX = "part:";

export const FLAW_TYPES: CheckOption[] = [
  { value: "stain", label: "Stain" },
  { value: "hole_or_tear", label: "Hole or tear" },
  { value: "odour", label: "Odour" },
  { value: "pilling", label: "Pilling" },
  { value: "missing_button", label: "Missing button" },
  { value: "broken_zip", label: "Broken zip" },
  { value: "other", label: "Other" },
];

export const CHECK_GROUP_LABELS: Record<CheckGroup, string> = {
  style: "Style",
  size: "Size",
  label: "Label",
  parts: "Parts",
  condition: "Condition",
};

const YES_NO: CheckOption[] = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];
const PRESENT_MISSING: CheckOption[] = [
  { value: "present", label: "Present" },
  { value: "missing", label: "Missing" },
];

function expectedPartNames(expectedParts: unknown): string[] {
  if (!Array.isArray(expectedParts)) return [];
  const names: string[] = [];
  for (const p of expectedParts) {
    if (typeof p !== "string") continue;
    const name = p.trim();
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

export function buildChecklist(product: {
  size: string | null;
  colour: string | null;
  expectedParts: unknown;
}): CheckDef[] {
  const checks: CheckDef[] = [
    { name: "style_match", group: "style", label: "Same style as the catalog photos?", options: YES_NO },
  ];
  const colour = product.colour?.trim();
  if (colour) {
    checks.push({ name: "colour_match", group: "style", label: `Colour is ${colour}?`, options: YES_NO });
  }
  const size = product.size?.trim();
  if (size) {
    checks.push({
      name: "size_match",
      group: "size",
      label: `Size label says ${size}?`,
      options: [...YES_NO, { value: "no_label", label: "No label" }],
    });
  }
  checks.push(
    { name: "brand_label", group: "label", label: "Brand label present?", options: PRESENT_MISSING },
    { name: "care_label", group: "label", label: "Care label present?", options: PRESENT_MISSING },
    {
      name: "tags",
      group: "label",
      label: "Hang tags attached?",
      options: [
        { value: "attached", label: "Attached" },
        { value: "removed", label: "Removed" },
      ],
    },
  );
  for (const part of expectedPartNames(product.expectedParts)) {
    checks.push({ name: `${PART_PREFIX}${part}`, group: "parts", label: `${part} present?`, options: PRESENT_MISSING });
  }
  checks.push(
    {
      name: "worn",
      group: "condition",
      label: "Signs of wear or washing?",
      options: [
        { value: "no", label: "No" },
        { value: "yes", label: "Yes" },
      ],
    },
    {
      name: CONDITION_CHECK,
      group: "condition",
      label: "Overall condition",
      options: [
        { value: NO_FLAWS, label: "No flaws" },
        { value: "minor_flaw", label: "Minor flaw" },
        { value: "needs_cleaning_or_repair", label: "Needs cleaning or repair" },
        { value: "not_sellable", label: "Not sellable" },
      ],
    },
  );
  return checks;
}

export type ValidateAnswersResult =
  | { ok: true; answers: { checkName: string; result: string }[] }
  | { ok: false; error: string; missing: string[] };

export function validateAnswers(
  checks: CheckDef[],
  answers: Record<string, string>,
  flaws: string[],
): ValidateAnswersResult {
  const names = new Set(checks.map((c) => c.name));
  const unknown = Object.keys(answers).filter((k) => !names.has(k));
  if (unknown.length > 0) {
    return { ok: false, error: `Unknown check: ${unknown[0]}.`, missing: [] };
  }

  const missing = checks
    .filter((c) => {
      const a = Object.hasOwn(answers, c.name) ? answers[c.name] : undefined;
      return !c.options.some((o) => o.value === a);
    })
    .map((c) => c.name);

  const known = new Set(FLAW_TYPES.map((f) => f.value));
  const uniqueFlaws = [...new Set(flaws)];
  if (uniqueFlaws.some((f) => !known.has(f))) {
    return { ok: false, error: "One of the selected flaws is not valid.", missing: [...missing, FLAWS_CHECK] };
  }

  const condition = Object.hasOwn(answers, CONDITION_CHECK) ? answers[CONDITION_CHECK] : undefined;
  let flawProblem: string | null = null;
  if (condition === NO_FLAWS && uniqueFlaws.length > 0) {
    flawProblem = "Remove the flaws, or change the overall condition.";
  } else if (condition && condition !== NO_FLAWS && missing.indexOf(CONDITION_CHECK) === -1 && uniqueFlaws.length === 0) {
    flawProblem = "Choose at least one flaw, or set the overall condition to No flaws.";
  }
  if (flawProblem) missing.push(FLAWS_CHECK);

  if (missing.length > 0) {
    const error =
      missing.length === 1 && flawProblem
        ? flawProblem
        : missing.some((m) => m !== FLAWS_CHECK)
          ? "Answer every check before saving."
          : flawProblem ?? "Answer every check before saving.";
    return { ok: false, error, missing };
  }

  const result: { checkName: string; result: string }[] = checks.map((c) => ({
    checkName: c.name,
    result: answers[c.name],
  }));
  if (uniqueFlaws.length > 0) {
    result.push({ checkName: FLAWS_CHECK, result: [...uniqueFlaws].sort().join(",") });
  }
  return { ok: true, answers: result };
}
