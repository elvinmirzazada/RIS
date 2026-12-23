import type { ReactNode } from "react";
import { cn } from "./cn";

const tones = {
  danger: "border-danger/30 bg-danger-soft text-danger-ink",
  warning: "border-warning bg-warning-soft text-warning-ink",
  success: "border-accent/30 bg-success-soft text-success-ink",
  info: "border-line bg-sunken text-ink",
};

export function Alert({ tone = "info", children, className, live }: { tone?: keyof typeof tones; children: ReactNode; className?: string; live?: boolean }) {
  const role = (live ?? tone === "danger") ? "alert" : tone === "success" ? "status" : undefined;
  return <div role={role} className={cn("rounded-control border px-4 py-3 text-base font-medium", tones[tone], className)}>{children}</div>;
}
