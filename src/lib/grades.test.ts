import { describe, expect, it } from "vitest";
import { DEFAULT_GRADE_ACTIONS, gradeActionsSchema } from "@/lib/grades";

describe("grade actions", () => {
  it("default map satisfies the schema", () => {
    expect(gradeActionsSchema.safeParse(DEFAULT_GRADE_ACTIONS).success).toBe(true);
  });
});
