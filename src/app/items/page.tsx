import { AppLink } from "@/components/ui/link-progress";
import { redirect } from "next/navigation";
import type { Grade } from "@/generated/prisma/client";
import { filtersToQuery, listMerchantItems, parseItemFilters } from "@/lib/merchant-items";
import { requireRole } from "@/lib/session";
import { formatDateTime } from "@/lib/time";
import { resolveScope } from "./scope";
import { Alert } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select } from "@/components/ui/field";
import { GRADE_CLASS, GradeBadge } from "@/components/ui/grade";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";

const PAGE_SIZE = 50;
const GRADES: Grade[] = ["A", "B", "C", "D", "X"];

export default async function ItemsPage({ searchParams }: PageProps<"/items">) {
  const user = await requireRole("MERCHANT", "MERCHANT_ADMIN", "ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const sp = await searchParams;
  const scope = await resolveScope(user, sp.merchant);

  if (scope.kind === "none") {
    return (
      <div className="flex max-w-xl flex-col gap-4">
        <PageHeader title="Items" />
        <Alert tone="danger">Your account is not linked to a merchant. Please contact support.</Alert>
      </div>
    );
  }

  if (scope.kind === "pick") {
    return (
      <div className="flex max-w-xl flex-col gap-4">
        <PageHeader title="Items" />
        {scope.unknown && <Alert tone="danger">That merchant does not exist.</Alert>}
        <Card as="div" className="p-4 sm:p-5">
          <MerchantPicker merchants={scope.merchants} selectedId="" />
        </Card>
        {scope.merchants.length === 0 && <EmptyState title="There are no merchants yet." />}
      </div>
    );
  }

  const { merchant } = scope;
  const merchants = scope.merchants;
  const filters = parseItemFilters(sp);
  const rawPage = Array.isArray(sp.page) ? sp.page[0] : sp.page;
  const pageNum = Number.parseInt(rawPage ?? "1", 10);
  const result = await listMerchantItems({
    merchantId: merchant.id,
    filters,
    page: Number.isFinite(pageNum) ? pageNum : 1,
    pageSize: PAGE_SIZE,
  });
  const { items, total, page, pageSize, gradeCounts } = result;

  const isAdmin = user.role !== "MERCHANT";
  const merchantExtra: Record<string, string> = isAdmin ? { merchant: merchant.id } : {};
  const base = "/items";
  const href = (path: string, extra: Record<string, string> = {}) => {
    const qs = filtersToQuery(filters, { ...merchantExtra, ...extra });
    return qs ? `${path}?${qs}` : path;
  };
  const pageHref = (p: number) => href(base, p > 1 ? { page: String(p) } : {});
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  if (page > lastPage) redirect(pageHref(lastPage));
  const clearHref = isAdmin ? `${base}?merchant=${encodeURIComponent(merchant.id)}` : base;
  const filtered = filters.grades.length > 0 || Boolean(filters.from || filters.to || filters.query);
  const allCount = GRADES.reduce((n, g) => n + gradeCounts[g], 0);
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, (page - 1) * pageSize + items.length);
  const backQuery = filtersToQuery(filters, { ...merchantExtra, ...(page > 1 ? { page: String(page) } : {}) });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={`Inspected items${isAdmin ? `: ${merchant.name}` : ""}`} description={`${total} ${total === 1 ? "item" : "items"}`} actions={
        total > 0 ? (
          <ButtonLink href={href("/items/export")} variant="primary" prefetch={false} className="max-sm:w-full">
            Export CSV
          </ButtonLink>
        ) : null
      } />

      {merchants && <MerchantPicker merchants={merchants} selectedId={merchant.id} />}

      <Card as="div" className="p-4 sm:p-5">
        <form method="get" className="flex flex-col gap-4">
          {isAdmin && <input type="hidden" name="merchant" value={merchant.id} />}
          <fieldset className="flex flex-wrap items-center gap-2">
            <legend className="mb-2 text-base font-medium">Grade</legend>
            {GRADES.map((g) => (
              <label key={g} className="cursor-pointer">
                <input
                  type="checkbox"
                  name="grade"
                  value={g}
                  defaultChecked={filters.grades.includes(g)}
                  className="peer sr-only"
                />
                <span
                  className="inline-flex min-h-touch items-center gap-2 rounded-pill border border-line-strong bg-surface py-1 pl-1.5 pr-4 text-base transition-colors hover:bg-sunken peer-checked:border-2 peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
                >
                  <span aria-hidden className={`inline-flex size-8 items-center justify-center rounded-pill text-base font-bold ${GRADE_CLASS[g]}`}>{g}</span>
                  <span className="sr-only">Grade {g}, </span>
                  <span className="font-medium">{gradeCounts[g]}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-[10rem_10rem_minmax(0,1fr)_auto] lg:items-end">
            <Field label="Saved from" htmlFor="from">
              <Input id="from" type="date" name="from" defaultValue={filters.from ?? ""} />
            </Field>
            <Field label="Saved to" htmlFor="to">
              <Input id="to" type="date" name="to" defaultValue={filters.to ?? ""} />
            </Field>
            <Field label="Search" htmlFor="q" className="col-span-2 lg:col-span-1">
              <Input id="q" name="q" defaultValue={filters.query ?? ""} placeholder="SKU, title or order number" />
            </Field>
            <div className="flex items-center gap-2 col-span-2 lg:col-span-1">
              <Button type="submit" className="max-sm:flex-1">Apply</Button>
              <ButtonLink href={clearHref} variant="quiet">Clear</ButtonLink>
            </div>
          </div>
        </form>
      </Card>

      {total === 0 && !filtered && allCount === 0 && <EmptyState title="No inspected items yet." />}
      {total === 0 && (filtered || allCount > 0) && (
        <EmptyState title="No items match these filters." action={<ButtonLink href={clearHref}>Clear filters</ButtonLink>} />
      )}

      {total > 0 && (
        <>
          <Table>
            <THead>
              <tr>
                <Th>Photo</Th>
                <Th>Saved</Th>
                <Th>Grade</Th>
                <Th>Product</Th>
                <Th>SKU</Th>
                <Th>Size</Th>
                <Th>Colour</Th>
                <Th>Order number</Th>
                <Th>Action</Th>
              </tr>
            </THead>
            <TBody>
              {items.map((it) => {
                const detail = `/items/${it.id}${backQuery ? `?${backQuery}` : ""}`;
                return (
                  <Tr key={it.id}>
                    <Td className="order-1 row-span-2 max-lg:w-16">
                      <AppLink href={detail} aria-label="Open item" className="block size-16 lg:size-12">
                        {it.thumbnailPhotoId ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={`/photos/${it.thumbnailPhotoId}`} alt="" loading="lazy" className="size-16 rounded-control border border-line object-cover lg:size-12" />
                        ) : (
                          <span className="block size-16 rounded-control border border-line bg-sunken lg:size-12" />
                        )}
                      </AppLink>
                    </Td>
                    <Td label="Saved" className="order-6 whitespace-nowrap text-sm text-muted lg:text-base lg:text-ink">{formatDateTime(it.savedAt)}</Td>
                    <Td className="order-3 ml-auto"><GradeBadge grade={it.grade} /></Td>
                    <Td className="order-2 min-w-0 max-lg:basis-[calc(100%-8.5rem)]">
                      <AppLink href={detail} className="text-lg font-semibold underline-offset-2 hover:underline lg:text-base">{it.productTitle ?? "Unidentified"}</AppLink>
                    </Td>
                    <Td label="SKU" className="order-7 whitespace-nowrap text-sm text-muted lg:text-base lg:text-ink">{it.sku}</Td>
                    <Td label="Size" className="order-4 text-base max-lg:font-medium">{it.size}</Td>
                    <Td label="Colour" className="order-5 text-base">{it.colour}</Td>
                    <Td label="Order" className="order-8 whitespace-nowrap text-sm text-muted lg:text-base lg:text-ink">{it.orderNumber}</Td>
                    <Td className="order-9 max-lg:mt-1 max-lg:w-full max-lg:border-t max-lg:border-line max-lg:pt-2">{it.gradeAction}</Td>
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

function MerchantPicker({
  merchants,
  selectedId,
}: {
  merchants: { id: string; name: string; companyName?: string }[];
  selectedId: string;
}) {
  const manyCompanies = new Set(merchants.map((m) => m.companyName)).size > 1;
  return (
    <form method="get" className="flex items-end gap-2">
      <Field label="Merchant" htmlFor="merchant" className="min-w-0 flex-1 sm:max-w-sm sm:flex-none sm:basis-80">
        <Select id="merchant" name="merchant" defaultValue={selectedId}>
          {!selectedId && <option value="" disabled>Choose a merchant</option>}
          {merchants.map((m) => <option key={m.id} value={m.id}>{manyCompanies ? `${m.name} (${m.companyName})` : m.name}</option>)}
        </Select>
      </Field>
      <Button type="submit" variant="secondary">Show</Button>
    </form>
  );
}
