import { notFound } from "next/navigation";
import { listMerchantsFor } from "@/lib/merchants";
import { requireRole } from "@/lib/session";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { MerchantPicker } from "./merchant-picker";
import { ProductList } from "./product-list";

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const sp = await searchParams;

  // Only merchants this person may manage. A merchant outside that list is a 404 and shows no data.
  const merchants = await listMerchantsFor(user);
  const requested = first(sp.merchant);
  const current = requested ? merchants.find((m) => m.id === requested) : merchants[0];
  if (requested && !current) notFound();

  if (!current) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Products" />
        <EmptyState title="No merchants yet." action={<ButtonLink href="/admin/merchants" variant="primary">Go to merchants</ButtonLink>}>
          Products belong to a merchant. Create a merchant first, then upload its catalog.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Products"
        description={`Catalog of ${current.name}`}
        actions={
          <>
            <ButtonLink href={`/admin/merchants/${current.id}`} variant="secondary">Upload a catalog</ButtonLink>
          </>
        }
      />
      {merchants.length > 1 && (
        <Card as="div" className="p-4">
          <MerchantPicker merchants={merchants} currentId={current.id} />
        </Card>
      )}
      <ProductList merchantId={current.id} q={first(sp.q) ?? ""} pageParam={first(sp.page)} />
    </div>
  );
}
