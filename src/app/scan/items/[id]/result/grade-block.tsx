import type { Grade } from "@/generated/prisma/client";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { GRADE_CLASS } from "@/components/ui/grade";

/** Big grade letter. The letter is always shown, colour only supports it. */
export function GradeBlock({ grade, className }: { grade: Grade; className?: string }) {
  return (
    <div className={cn("flex items-center gap-5 rounded-card px-6 py-5 md:flex-col md:justify-center md:gap-1 md:py-8", GRADE_CLASS[grade], className)}>
      <div aria-hidden="true" className="text-9xl font-bold leading-none">{grade}</div>
      <div className="text-2xl font-semibold"><span className="sr-only">Result: </span>Grade {grade}</div>
    </div>
  );
}

export function Reasons({ grade, reasons }: { grade: Grade; reasons: string[] }) {
  return (
    <Card>
      <h2 className="mb-2 text-xl font-semibold">Why</h2>
      {reasons.length > 0 ? (
        <ul className="flex list-disc flex-col gap-1 pl-6 text-lg">
          {reasons.map((r) => <li key={r}>{r}</li>)}
        </ul>
      ) : (
        <p className="text-lg">
          {grade === "A" ? "Matches the catalog, tags attached, no flaws." : "No reasons recorded."}
        </p>
      )}
    </Card>
  );
}

export function ActionBox({ action }: { action: string }) {
  return (
    <section className="flex flex-col justify-center rounded-card border-2 border-accent bg-surface p-5">
      <h2 className="text-lg font-semibold text-muted">What to do</h2>
      <p className="mt-1 whitespace-pre-wrap text-3xl font-bold">{action}</p>
    </section>
  );
}

export function PhotoThumbs({ photos, labels }: { photos: { id: string; shotType: string }[]; labels: Record<string, string> }) {
  if (photos.length === 0) return null;
  return (
    <Card>
      <h2 className="mb-3 text-xl font-semibold">Photos</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {photos.map((p) => (
          <li key={p.id} className="flex flex-col gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/photos/${p.id}`} alt={labels[p.shotType] ?? p.shotType} className="aspect-square w-full rounded-control border border-line bg-sunken object-cover" />
            <span className="text-base text-muted">{labels[p.shotType] ?? p.shotType}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
