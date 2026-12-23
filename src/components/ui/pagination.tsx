import { ButtonLink } from "./button";

export function Pagination({ from, to, total, prevHref, nextHref }: { from: number; to: number; total: number; prevHref?: string; nextHref?: string }) {
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-base text-muted">Showing {from} to {to} of {total}</p>
      <div className="flex gap-2">
        {prevHref && <ButtonLink href={prevHref}>Previous</ButtonLink>}
        {nextHref && <ButtonLink href={nextHref}>Next</ButtonLink>}
      </div>
    </nav>
  );
}
