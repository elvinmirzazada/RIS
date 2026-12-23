import { z } from "zod";

export const GRADES = ["A", "B", "C", "D", "X"] as const;

export const gradeActionsSchema = z.object({
  A: z.string().min(1),
  B: z.string().min(1),
  C: z.string().min(1),
  D: z.string().min(1),
  X: z.string().min(1),
});

export type GradeActions = z.infer<typeof gradeActionsSchema>;

export const DEFAULT_GRADE_ACTIONS: GradeActions = {
  A: "Restock",
  B: "Restock as B-grade or outlet",
  C: "Clean or repair",
  D: "Recycle or return to merchant",
  X: "Hold for merchant decision",
};
