import type { ReactNode } from "react";

export function EmptyState({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-line-strong bg-surface px-6 py-10 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {children && <p className="max-w-md text-base text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
