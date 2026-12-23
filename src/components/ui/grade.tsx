import type { ReactNode } from "react";
import type { Grade } from "@/generated/prisma/client";
import { cn } from "./cn";

export const GRADE_CLASS: Record<Grade, string> = {
  A: "bg-grade-a text-grade-a-ink",
  B: "bg-grade-b text-grade-b-ink",
  C: "bg-grade-c text-grade-c-ink",
  D: "bg-grade-d text-grade-d-ink",
  X: "bg-grade-x text-grade-x-ink",
};

/** Small square with the grade letter. The letter always carries the meaning, colour only supports it. */
export function GradeBadge({ grade, className }: { grade: Grade; className?: string }) {
  return (
    <span className={cn("inline-flex size-8 items-center justify-center rounded-control text-base font-bold", GRADE_CLASS[grade], className)}>
      <span className="sr-only">Grade </span>
      {grade}
    </span>
  );
}

/** Big letter beside the meaning and the merchant action. */
export function GradeBlock({ grade, title, children }: { grade: Grade; title: ReactNode; children?: ReactNode }) {
  return (
    <div className={cn("flex items-center gap-5 rounded-card px-5 py-4", GRADE_CLASS[grade])}>
      <span aria-hidden className="text-grade font-bold">{grade}</span>
      <div>
        <p className="text-lg font-semibold"><span className="sr-only">Grade {grade}: </span>{title}</p>
        {children && <p className="text-base">{children}</p>}
      </div>
    </div>
  );
}
