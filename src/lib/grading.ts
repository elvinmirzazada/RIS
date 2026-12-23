import { Grade } from "@/generated/prisma/client";
import { CONDITION_CHECK, PART_PREFIX } from "@/lib/checklist";

export type GradingInput = {
  hasProduct: boolean;
  answers: { checkName: string; result: string }[];
};

export type GradingResult = { grade: Grade; reasons: string[] };

type Rule = (get: (name: string) => string | undefined, partNames: string[]) => string | null;

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const X_RULES: Rule[] = [
  (get) => (get("style_match") === "no" ? "Style does not match the catalog" : null),
  (get) => (get("colour_match") === "no" ? "Colour does not match" : null),
  (get) => (get("size_match") === "no" ? "Size label does not match" : null),
];

const D_RULES: Rule[] = [(get) => (get(CONDITION_CHECK) === "not_sellable" ? "Not sellable" : null)];

const C_RULES: Rule[] = [
  (get) => (get("brand_label") === "missing" ? "Brand label missing" : null),
  (get) => (get("care_label") === "missing" ? "Care label missing" : null),
  (get, parts) => {
    const missing = parts.find((p) => get(`${PART_PREFIX}${p}`) === "missing");
    return missing === undefined ? null : `${capitalise(missing)} missing`;
  },
  (get) => (get(CONDITION_CHECK) === "needs_cleaning_or_repair" ? "Needs cleaning or repair" : null),
];

const B_RULES: Rule[] = [
  (get) => (get("size_match") === "no_label" ? "Size label missing" : null),
  (get) => (get("tags") === "removed" ? "Hang tags removed" : null),
  (get) => (get("worn") === "yes" ? "Signs of wear or washing" : null),
  (get) => (get(CONDITION_CHECK) === "minor_flaw" ? "Minor flaw" : null),
];

const TIERS: { grade: Grade; rules: Rule[] }[] = [
  { grade: Grade.X, rules: X_RULES },
  { grade: Grade.D, rules: D_RULES },
  { grade: Grade.C, rules: C_RULES },
  { grade: Grade.B, rules: B_RULES },
];

export function gradeItem(input: GradingInput): GradingResult {
  if (!input.hasProduct) return { grade: Grade.X, reasons: ["No catalog match"] };
  if (input.answers.length === 0) return { grade: Grade.X, reasons: ["Checklist not completed"] };

  const map = new Map(input.answers.map((a) => [a.checkName, a.result]));
  const get = (name: string) => map.get(name);
  const partNames = input.answers
    .map((a) => a.checkName)
    .filter((n) => n.startsWith(PART_PREFIX))
    .map((n) => n.slice(PART_PREFIX.length));

  for (const tier of TIERS) {
    const reasons = tier.rules.map((rule) => rule(get, partNames)).filter((r): r is string => r !== null);
    if (reasons.length > 0) return { grade: tier.grade, reasons };
  }
  return { grade: Grade.A, reasons: [] };
}
