import { notFound, redirect } from "next/navigation";
import { ItemStatus } from "@/generated/prisma/client";
import { getItemProgress } from "@/lib/items";
import { SHOT_TYPES } from "@/lib/photos/shots";
import { requireRole } from "@/lib/session";
import { ButtonLink } from "@/components/ui/button";
import { ActionBox, GradeBlock, PhotoThumbs, Reasons } from "./grade-block";
import { DiscardButton } from "./discard-button";
import { FinalizeForm } from "./finalize-form";

export default async function ResultPage({ params }: PageProps<"/scan/items/[id]/result">) {
  const user = await requireRole("OPERATOR", "MERCHANT_ADMIN", "ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const { id } = await params;

  const progress = await getItemProgress({ itemId: id, actor: user });
  if (!progress) notFound();
  const { item } = progress;
  if (item.status === ItemStatus.SAVED) redirect(`/scan/items/${id}`);
  if (progress.missingShots.length > 0) redirect(`/scan/items/${id}/photos`);

  const labels = Object.fromEntries(SHOT_TYPES.map((s) => [s.value, s.label]));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 pb-56">
      <div>
        <p className="text-base text-muted">{item.merchant.name}</p>
        <h1 className="text-2xl font-semibold sm:text-3xl">
          {item.product ? item.product.title : "Unidentified garment"}
        </h1>
        {item.product && (
          <p className="mt-1 text-lg text-muted">
            {[item.product.sku, item.product.size && `size ${item.product.size}`, item.product.colour].filter(Boolean).join(", ")}
          </p>
        )}
        {!item.product && item.note && <p className="mt-1 whitespace-pre-wrap text-base">{item.note}</p>}
      </div>

      <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
        <GradeBlock grade={progress.grade} />
        <ActionBox action={progress.action} />
      </div>
      <Reasons grade={progress.grade} reasons={progress.reasons} />
      <PhotoThumbs photos={progress.photos} labels={labels} />

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface p-4 shadow-raised">
        <div className="mx-auto flex max-w-3xl flex-col gap-2">
          <FinalizeForm itemId={id} />
          <div className="flex items-center justify-between gap-3">
            <ButtonLink href={`/scan/items/${id}/photos`} variant="secondary" size="lg">
              Back to photos
            </ButtonLink>
            <DiscardButton itemId={id} />
          </div>
        </div>
      </div>
    </div>
  );
}
