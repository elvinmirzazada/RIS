import type { ReactNode } from "react";

/** Heading for a block of a page that is not in a card (a table or a list). */
export function SectionHeading({ children, description }: { children: ReactNode; description?: ReactNode }) {
  return (
    <div className="mb-3">
      <h2 className="text-xl font-semibold">{children}</h2>
      {description && <p className="mt-1 max-w-2xl text-base text-muted">{description}</p>}
    </div>
  );
}
