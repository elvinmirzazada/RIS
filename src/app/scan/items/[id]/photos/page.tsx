import { notFound, redirect } from "next/navigation";
import { ItemStatus } from "@/generated/prisma/client";
import { getItemProgress } from "@/lib/items";
import { SHOT_TYPES } from "@/lib/photos/shots";
import { requireRole } from "@/lib/session";
import { DiscardButton } from "@/app/scan/items/[id]/result/discard-button";
import { buttonClass, ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ShotTile } from "./shot-tile";

export default async function PhotosPage({ params }: PageProps<"/scan/items/[id]/photos">) {
  const user = await requireRole("OPERATOR", "MERCHANT_ADMIN", "ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const { id } = await params;

  const progress = await getItemProgress({ itemId: id, actor: user });
  if (!progress) notFound();
  if (progress.item.status === ItemStatus.SAVED) redirect(`/scan/items/${id}`);

  const { item, photos, requiredShots, missingShots } = progress;
  const product = item.product;
  const ready = missingShots.length === 0;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 pb-40">
      <PageHeader
        title={product ? product.title : "Unidentified garment"}
        description={product ? `SKU ${product.sku ?? "-"} · Size ${product.size ?? "-"} · Colour ${product.colour ?? "-"}` : undefined}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {SHOT_TYPES.map((shot) => (
          <ShotTile
            key={shot.value}
            itemId={id}
            shotType={shot.value}
            label={shot.label}
            hint={shot.hint}
            required={requiredShots.includes(shot.value)}
            photoId={photos.find((p) => p.shotType === shot.value)?.id ?? null}
          />
        ))}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface p-4 shadow-raised">
        <div className="mx-auto flex max-w-4xl flex-col gap-2">
          {!ready && (
            <p role="status" className="text-base font-medium text-warning-ink">
              {missingShots.length} required {missingShots.length === 1 ? "photo" : "photos"} missing
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {ready ? (
              <ButtonLink href={`/scan/items/${id}/result`} variant="primary" size="lg" className="max-sm:w-full sm:min-w-44">
                Continue
              </ButtonLink>
            ) : (
              <span aria-disabled="true" className={buttonClass("secondary", "lg", "max-sm:w-full sm:min-w-44 border-dashed text-muted")}>
                Continue
              </span>
            )}
            <ButtonLink href="/scan" variant="secondary" size="lg" className="max-sm:flex-1">
              Back to scan
            </ButtonLink>
            <DiscardButton itemId={id} />
          </div>
        </div>
      </div>
    </div>
  );
}
