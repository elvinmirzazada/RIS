import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

export function Card({ as: Tag = "section", className, ...rest }: ComponentProps<"div"> & { as?: "section" | "aside" | "div" }) {
  return <Tag className={cn("rounded-card border border-line bg-surface p-5 shadow-card", className)} {...rest} />;
}

export function CardTitle({ children, aside, className }: { children: ReactNode; aside?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-4 flex items-center justify-between gap-3", className)}>
      <h2 className="text-xl font-semibold">{children}</h2>
      {aside}
    </div>
  );
}
