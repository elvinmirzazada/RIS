import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

const box =
  "flex min-h-touch-lg items-center justify-center rounded-control border border-line-strong bg-surface px-5 py-2 text-lg font-medium transition-colors " +
  "peer-checked:border-2 peer-checked:border-accent peer-checked:bg-accent-soft peer-checked:text-accent-ink " +
  "peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent hover:bg-sunken";

/** One large option of a radio group or a checkbox group. Put several in a flex row. */
export function ChoiceChip({ children, className, type = "radio", ...rest }: Omit<ComponentProps<"input">, "children"> & { children: ReactNode }) {
  return (
    <label className={cn("cursor-pointer", className)}>
      <input type={type} className="peer sr-only" {...rest} />
      <span className={box}>{children}</span>
    </label>
  );
}

/** Visible checkbox with a large target, for lists of conditions. */
export function CheckboxRow({ children, className, ...rest }: Omit<ComponentProps<"input">, "type" | "children"> & { children: ReactNode }) {
  return (
    <label className={cn("flex min-h-touch cursor-pointer items-center gap-3 py-1 text-base", className)}>
      <input type="checkbox" className="size-6 shrink-0 accent-accent" {...rest} />
      {children}
    </label>
  );
}
