import type { ReactNode } from "react";
import { cn } from "./cn";

/** Label and value pairs. Stacked on a phone, two columns from sm. */
export function DetailList({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn("flex flex-col text-base", className)}>{children}</dl>;
}

export function DetailRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-line py-3 first:pt-0 last:border-b-0 last:pb-0 sm:flex-row sm:gap-4">
      <dt className="text-muted sm:w-44 sm:shrink-0">{label}</dt>
      <dd className="min-w-0 flex-1 break-words">{children}</dd>
    </div>
  );
}
