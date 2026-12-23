import { notFound } from "next/navigation";
import { z } from "zod";
import { canAccessMerchant } from "@/lib/access";
import { prisma } from "@/lib/db";
import { buildChecklist } from "@/lib/checklist";
import { requireRole } from "@/lib/session";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { CheckForm } from "./check-form";
import { Gallery } from "./gallery";

function photoList(photoLinks: unknown): string[] {
  const parsed = z.array(z.string()).safeParse(photoLinks);
  return parsed.success ? parsed.data.filter((s) => s.trim() !== "") : [];
}

function partList(expectedParts: unknown): string[] {
  const parsed = z.array(z.unknown()).safeParse(expectedParts);
  return parsed.success ? parsed.data.filter((p): p is string => typeof p === "string") : [];
}

export default async function CheckPage({ params }: PageProps<"/scan/check/[productId]">) {
  const user = await requireRole("OPERATOR", "MERCHANT_ADMIN", "ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const { productId } = await params;

  const product = await prisma.product.findUnique({ where: { id: productId }, include: { merchant: true } });
  if (!product || !(await canAccessMerchant(user, product.merchantId))) notFound();

  const checks = buildChecklist(product);
  const parts = partList(product.expectedParts);
  const rows: [string, string | null][] = [
    ["SKU", product.sku],
    ["EAN", product.ean],
    ["Brand", product.brand],
    ["Material", product.material],
    ["Expected parts", parts.length > 0 ? parts.join(", ") : null],
  ];

  return (
    <div className="grid items-start gap-4 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-6">
      <Card as="aside" aria-label="Catalog product" className="flex flex-col gap-4 md:sticky md:top-[calc(var(--spacing-topbar)+1rem)] md:max-h-[calc(100vh-var(--spacing-topbar)-2rem)] md:overflow-y-auto">
        <div className="flex gap-4 md:flex-col">
          <Gallery photos={photoList(product.photoLinks)} title={product.title} className="w-32 shrink-0 md:w-full md:max-w-sm" />
          <div className="min-w-0 flex-1">
            <p className="text-base text-muted">{product.merchant.name}</p>
            <h1 className="text-xl font-semibold md:text-2xl">{product.title}</h1>
            {!product.active && <Badge className="mt-1">Not in the active catalog</Badge>}
            <p className="mt-2 text-lg font-semibold">
              Size {product.size ?? "-"} <span aria-hidden className="text-muted">·</span> {product.colour ?? "-"}
            </p>
          </div>
        </div>
        <details className="md:hidden">
          <summary className="flex min-h-touch cursor-pointer items-center text-base font-medium text-accent-ink">Product details</summary>
          <DetailRows rows={rows} />
        </details>
        <div className="hidden md:block">
          <DetailRows rows={rows} />
        </div>
      </Card>
      <CheckForm productId={product.id} checks={checks} />
    </div>
  );
}

function DetailRows({ rows }: { rows: [string, string | null][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-line pt-3 text-base">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="break-words">{value ?? "-"}</dd>
        </div>
      ))}
    </dl>
  );
}
