import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getMerchantItem } from "@/lib/merchant-items";
import { requireRole } from "@/lib/session";
import { formatDateTime } from "@/lib/time";
import { ActionBox, GradeBlock, Reasons } from "@/app/scan/items/[id]/result/grade-block";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { DetailList, DetailRow } from "@/components/ui/detail-list";
import { PageHeader } from "@/components/ui/page-header";
import { resolveScope } from "../scope";

export default async function ItemDetailPage({ params, searchParams }: PageProps<"/items/[id]">) {
  const user = await requireRole("MERCHANT", "MERCHANT_ADMIN", "ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const { id } = await params;
  const sp = await searchParams;
  const scope = await resolveScope(user, sp.merchant);
  if (scope.kind === "pick" && !sp.merchant) {
    const found = await prisma.item.findUnique({ where: { id }, select: { merchantId: true } });
    if (found && scope.merchants.some((m) => m.id === found.merchantId)) {
      redirect(`/items/${encodeURIComponent(id)}?merchant=${encodeURIComponent(found.merchantId)}`);
    }
  }
  if (scope.kind !== "merchant") notFound();

  const item = await getMerchantItem({ merchantId: scope.merchant.id, itemId: id });
  if (!item) notFound();

  const back = new URLSearchParams();
  for (const key of ["grade", "from", "to", "q", "page"]) {
    const v = Array.isArray(sp[key]) ? sp[key][0] : sp[key];
    if (v) back.set(key, v);
  }
  if (user.role !== "MERCHANT") back.set("merchant", scope.merchant.id);
  const backHref = back.size > 0 ? `/items?${back.toString()}` : "/items";

  const catalogPhoto = item.product?.photoLinks[0] ?? null;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <PageHeader
        title="Item report"
        actions={<ButtonLink href={backHref} variant="secondary" className="max-sm:w-full">Back to items</ButtonLink>}
      />

      <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
        <GradeBlock grade={item.grade} />
        {item.gradeAction ? <ActionBox action={item.gradeAction} /> : <div />}
      </div>

      <Reasons grade={item.grade} reasons={item.reasons} />

      <Card>
        <CardTitle>Inspection photos</CardTitle>
        {item.photos.length === 0 ? (
          <p className="text-base text-muted">No photos were taken.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {item.photos.map((p) => (
              <li key={p.id} className="flex flex-col gap-1">
                <a href={`/photos/${p.id}`} target="_blank" rel="noopener noreferrer" aria-label={`${p.label} (opens full size in a new tab)`} className="rounded-control">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/photos/${p.id}`} alt={p.label} loading="lazy" className="aspect-square w-full rounded-control border border-line bg-sunken object-cover" />
                </a>
                <span className="text-base text-muted">{p.label}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardTitle>Product</CardTitle>
        {item.product ? (
          <div className="flex flex-col gap-4 sm:flex-row">
            {catalogPhoto && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={catalogPhoto} alt="Catalog photo" className="size-32 shrink-0 rounded-control border border-line object-cover" />
            )}
            <DetailList className="min-w-0 flex-1">
              <DetailRow label="Title">{item.product.title}</DetailRow>
              <DetailRow label="SKU">{item.product.sku}</DetailRow>
              <DetailRow label="EAN">{item.product.ean ?? "-"}</DetailRow>
              <DetailRow label="Size">{item.product.size ?? "-"}</DetailRow>
              <DetailRow label="Colour">{item.product.colour ?? "-"}</DetailRow>
              <DetailRow label="Brand">{item.product.brand ?? "-"}</DetailRow>
            </DetailList>
          </div>
        ) : (
          <div className="text-base">
            <p className="font-medium">Unidentified garment</p>
            <p className="mt-1 whitespace-pre-wrap">{item.note ?? "No note was written."}</p>
          </div>
        )}
      </Card>

      <Card>
        <CardTitle>Checklist</CardTitle>
        {item.answers.length === 0 && item.flaws.length === 0 ? (
          <p className="text-base text-muted">No checklist answers were recorded.</p>
        ) : (
          <DetailList>
            {item.answers.map((a) => (
              <DetailRow key={a.checkName} label={a.label}>{a.resultLabel}</DetailRow>
            ))}
            {item.flaws.length > 0 && (
              <DetailRow label="Flaws found">
                <ul className="list-disc pl-5">{item.flaws.map((f) => <li key={f}>{f}</li>)}</ul>
              </DetailRow>
            )}
          </DetailList>
        )}
      </Card>

      <Card>
        <CardTitle>Details</CardTitle>
        <DetailList>
          <DetailRow label="Order number">{item.orderNumber ?? "-"}</DetailRow>
          {item.product && <DetailRow label="Note">{item.note ? <span className="whitespace-pre-wrap">{item.note}</span> : "-"}</DetailRow>}
          <DetailRow label="Checked by">{item.operatorName}</DetailRow>
          <DetailRow label="Checked at">{formatDateTime(item.scannedAt)}</DetailRow>
          <DetailRow label="Saved at">{formatDateTime(item.savedAt)}</DetailRow>
        </DetailList>
      </Card>
    </div>
  );
}
