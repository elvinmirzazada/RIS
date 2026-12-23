import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

export const controlClass =
  "w-full rounded-control border border-line-strong bg-surface px-3 py-2 text-base text-ink placeholder:text-muted disabled:bg-sunken aria-[invalid=true]:border-danger aria-[invalid=true]:border-2";

const sizeClass = { md: "min-h-touch", lg: "min-h-touch-lg text-lg" } as const;

export function Field({
  label,
  htmlFor,
  hint,
  error,
  className,
  children,
}: {
  label: ReactNode;
  htmlFor: string;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-base font-medium">{label}</label>
      {hint && <p id={`${htmlFor}-hint`} className="text-sm text-muted">{hint}</p>}
      {children}
      {error && <p id={`${htmlFor}-error`} role="alert" className="text-sm font-medium text-danger-ink">{error}</p>}
    </div>
  );
}

/** `size="lg"` is the 56 px control used on operator screens. */
export function Input({ className, size = "md", ...rest }: Omit<ComponentProps<"input">, "size"> & { size?: keyof typeof sizeClass }) {
  return <input className={cn(controlClass, sizeClass[size], className)} {...rest} />;
}

export function Select({ className, size = "md", ...rest }: Omit<ComponentProps<"select">, "size"> & { size?: keyof typeof sizeClass }) {
  return <select className={cn(controlClass, sizeClass[size], "pr-8", className)} {...rest} />;
}

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cn(controlClass, "min-h-touch", className)} {...rest} />;
}
