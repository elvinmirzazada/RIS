import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getMerchantFor } from "@/lib/merchants";
import { searchProducts } from "@/lib/catalog/search";
import { requireRole } from "@/lib/session";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";

const PAGE_SIZE = 50;

function firstPhoto(photoLinks: unknown): string | null {
  const parsed = z.array(z.string()).safeParse(photoLinks);
  return parsed.success && parsed.data.length > 0 ? parsed.data[0] : null;
}

export default async function ProductsPage({
  params,
  searchParams,
}: PageProps<"/admin/merchants/[id]/products">) {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");
  const { id } = await params;
  const sp = await searchParams;

  const merchant = await getMerchantFor(user, id);
  if (!merchant) notFound();

  const rawQ = sp.q;
  const q = (Array.isArray(rawQ) ? rawQ[0] : rawQ) ?? "";
  const rawPage = Array.isArray(sp.page) ? sp.page[0] : sp.page;
  const pageNum = Number.parseInt(rawPage ?? "1", 10);

  const { products, total, page, pageSize } = await searchProducts({
    merchantId: id,
    query: q,
    page: Number.isFinite(pageNum) ? pageNum : 1,
    pageSize: PAGE_SIZE,
  });

  const base = `/admin/merchants/${id}/products`;
  const pageHref = (p: number) => {
    const qs = new URLSearchParams();
    if (q.trim()) qs.set("q", q);
    if (p > 1) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `${base}?${s}` : base;
  };
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  if (page > lastPage) redirect(pageHref(lastPage));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, (page - 1) * pageSize + products.length);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${merchant.name}: products`}
        actions={<ButtonLink href={`/admin/merchants/${id}`} variant="secondary">Back to merchant</ButtonLink>}
      />
      <Card as="div" className="p-4">
        <form method="get" className="flex max-w-xl items-end gap-2">
          <Field label="Search products" htmlFor="q" className="min-w-0 flex-1">
            <Input id="q" name="q" defaultValue={q} placeholder="Search by SKU, EAN or title" />
          </Field>
          <Button type="submit">Search</Button>
        </form>
      </Card>

      {total === 0 && !q.trim() && (
        <EmptyState title="No products yet." action={<ButtonLink href={`/admin/merchants/${id}`} variant="primary">Upload a catalog</ButtonLink>} />
      )}
      {total === 0 && q.trim() && <EmptyState title="No products match your search." />}

      {total > 0 && (
        <>
          <Table>
            <THead>
              <tr>
                <Th>Photo</Th>
                <Th>SKU</Th>
                <Th>EAN</Th>
                <Th>Title</Th>
                <Th>Size</Th>
                <Th>Colour</Th>
                <Th>Brand</Th>
                <Th>Status</Th>
              </tr>
            </THead>
            <TBody>
              {products.map((p) => {
                const photo = firstPhoto(p.photoLinks);
                return (
                  <Tr key={p.id}>
                    <Td className="order-1 row-span-2 max-lg:w-16">
                      {photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photo} alt="" loading="lazy" className="size-16 rounded-control border border-line object-cover lg:size-12" />
                      ) : (
                        <span className="block size-16 rounded-control border border-line bg-sunken lg:size-12" />
                      )}
                    </Td>
                    <Td label="SKU" className="order-6 whitespace-nowrap text-sm text-muted lg:text-base lg:text-ink">{p.sku}</Td>
                    <Td label="EAN" className="order-7 whitespace-nowrap text-sm text-muted lg:text-base lg:text-ink">{p.ean}</Td>
                    <Td className="order-2 min-w-0 max-lg:basis-[calc(100%-5rem)] max-lg:text-lg max-lg:font-semibold">{p.title}</Td>
                    <Td label="Size" className="order-3 max-lg:font-medium">{p.size}</Td>
                    <Td label="Colour" className="order-4">{p.colour}</Td>
                    <Td label="Brand" className="order-5">{p.brand}</Td>
                    <Td className="order-8">{!p.active && <Badge>Inactive</Badge>}</Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
          <Pagination
            from={from}
            to={to}
            total={total}
            prevHref={page > 1 ? pageHref(page - 1) : undefined}
            nextHref={to < total ? pageHref(page + 1) : undefined}
          />
        </>
      )}
    </div>
  );
}
