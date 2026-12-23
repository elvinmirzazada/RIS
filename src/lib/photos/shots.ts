import { FLAWS_CHECK } from "@/lib/checklist";

export type ShotType = "tag_label" | "front" | "back" | "flaw";

export const SHOT_TYPES: { value: ShotType; label: string; hint: string }[] = [
  { value: "tag_label", label: "Tag and label", hint: "Hang tag and the size and care labels, readable" },
  { value: "front", label: "Front", hint: "Whole garment laid flat, front side" },
  { value: "back", label: "Back", hint: "Whole garment laid flat, back side" },
  { value: "flaw", label: "Flaw close-up", hint: "Close-up of the flaw, in focus" },
];

export function requiredShots(input: {
  hasProduct: boolean;
  answers: { checkName: string; result: string }[];
}): string[] {
  if (!input.hasProduct) return ["front", "back"];
  const required = ["tag_label", "front", "back"];
  const flaws = input.answers.find((a) => a.checkName === FLAWS_CHECK)?.result;
  if (flaws && flaws.trim() !== "") required.push("flaw");
  return required;
}
