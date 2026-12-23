import { AppLink } from "@/components/ui/link-progress";
import { redirect } from "next/navigation";
import type { Grade } from "@/generated/prisma/client";
import { listAccessibleMerchants } from "@/lib/access";
import { SAVED_PERIODS, type SavedPeriod, listSavedItems } from "@/lib/items";
import { getCurrentMerchantId } from "@/lib/scan/current-merchant";
import { requireRole } from "@/lib/session";
import { formatDateTime } from "@/lib/time";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { GRADE_CLASS, GradeBadge } from "@/components/ui/grade";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { MerchantSelect } from "../merchant-select";

const PAGE_SIZE = 50;
const GRADES: Grade[] = ["A", "B", "C", "D", "X"];
const PERIOD_LABEL: Record<SavedPeriod, string> = {
  today: "Today",
  yesterday: "Yesterday",
  week: "Last 7 days",
  all: "All",
};

function param(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function SavedItemsPage({ searchParams }: PageProps<"/scan/saved">) {
  const user = await requireRole("OPERATOR", "MERCHANT_ADMIN", "ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const sp = await searchParams;
  const rawPeriod = param(sp.period);
  const period = SAVED_PERIODS.find((p) => p === rawPeriod) ?? "today";
  const onlyMine = param(sp.mine) === "1";
  const pageNum = Number.parseInt(param(sp.page) ?? "1", 10);

  const [merchants, merchantId] = await Promise.all([listAccessibleMerchants(user), getCurrentMerchantId(user)]);
  const result = merchantId
    ? await listSavedItems({
        actor: user,
        merchantId,
        period,
        onlyMine,
        page: Number.isFinite(pageNum) ? pageNum : 1,
        pageSize: PAGE_SIZE,
      })
    : null;

  const href = (extra: { period?: SavedPeriod; mine?: boolean; page?: number }) => {
    const p = new URLSearchParams();
    const per = extra.period ?? period;
    const mine = extra.mine ?? onlyMine;
    if (per !== "today") p.set("period", per);
    if (mine) p.set("mine", "1");
    if (extra.page && extra.page > 1) p.set("page", String(extra.page));
    const qs = p.toString();
    return qs ? `/scan/saved?${qs}` : "/scan/saved";
  };

  if (result) {
    const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
    if (result.page > lastPage) redirect(href({ page: lastPage }));
  }

  const chip =
    "inline-flex min-h-touch items-center rounded-pill border border-line-strong bg-surface px-4 text-base font-medium hover:bg-sunken";
  const chipOn = "border-2 border-accent bg-accent-soft";

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <PageHeader
        title="Saved items"
        description={result ? `${result.total} ${result.total === 1 ? "item" : "items"}, ${PERIOD_LABEL[period].toLowerCase()}` : undefined}
      />

      <Card className="flex flex-col gap-4">
        {merchants.length === 0 ? (
          <Alert tone="danger">There are no merchants you can see yet. Please contact your administrator.</Alert>
        ) : (
          <MerchantSelect merchants={merchants} currentId={merchantId} />
        )}
        {merchantId && (
          <nav aria-label="Period and operator" className="flex flex-wrap items-center gap-2">
            {SAVED_PERIODS.map((p) => (
              <AppLink
                key={p}
                href={href({ period: p, page: 1 })}
                aria-current={p === period ? "true" : undefined}
                className={`${chip} ${p === period ? chipOn : ""}`}
              >
                {PERIOD_LABEL[p]}
              </AppLink>
            ))}
            <AppLink
              href={href({ mine: !onlyMine, page: 1 })}
              aria-pressed={onlyMine}
              className={`${chip} sm:ml-auto ${onlyMine ? chipOn : ""}`}
            >
              Only mine
            </AppLink>
          </nav>
        )}
      </Card>

      {!merchantId && merchants.length > 0 && <Alert tone="info">Choose a merchant to see its saved items.</Alert>}

      {result && (
        <>
          <ul aria-label="Items per grade" className="flex flex-wrap gap-2">
            {GRADES.map((g) => (
              <li
                key={g}
                className="inline-flex min-h-touch items-center gap-2 rounded-pill border border-line bg-surface py-1 pl-1.5 pr-4 text-base"
              >
                <span aria-hidden className={`inline-flex size-8 items-center justify-center rounded-pill font-bold ${GRADE_CLASS[g]}`}>{g}</span>
                <span className="sr-only">Grade {g}, </span>
                <span className="font-medium">{result.gradeCounts[g]}</span>
              </li>
            ))}
          </ul>

          {result.total === 0 ? (
            <EmptyState
              title={onlyMine ? "You have not saved any items in this period." : "Nothing saved in this period."}
              action={<ButtonLink href="/scan" variant="primary">Go to Scan</ButtonLink>}
            />
          ) : (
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
                    <Th>Merchant</Th>
                    <Th>Saved by</Th>
                  </tr>
                </THead>
                <TBody>
                  {result.items.map((it) => {
                    const detail = `/scan/items/${it.id}`;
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
                        <Td label="Saved" className="order-5 whitespace-nowrap text-sm text-muted lg:text-base lg:text-ink">{formatDateTime(it.savedAt)}</Td>
                        <Td className="order-3 ml-auto"><GradeBadge grade={it.grade} /></Td>
                        <Td className="order-2 min-w-0 max-lg:basis-[calc(100%-8.5rem)]">
                          <AppLink href={detail} className="text-lg font-semibold underline-offset-2 hover:underline lg:text-base">{it.productTitle ?? "Unidentified"}</AppLink>
                        </Td>
                        <Td label="SKU" className="order-6 whitespace-nowrap text-sm text-muted lg:text-base lg:text-ink">{it.sku}</Td>
                        <Td label="Size" className="order-4 text-base max-lg:font-medium">{it.size}</Td>
                        <Td label="Merchant" className="order-7 text-sm text-muted lg:text-base lg:text-ink">{it.merchantName}</Td>
                        <Td label="Saved by" className="order-8 text-sm text-muted lg:text-base lg:text-ink">{it.operatorName}</Td>
                      </Tr>
                    );
                  })}
                </TBody>
              </Table>
              <Pagination
                from={(result.page - 1) * result.pageSize + 1}
                to={(result.page - 1) * result.pageSize + result.items.length}
                total={result.total}
                prevHref={result.page > 1 ? href({ page: result.page - 1 }) : undefined}
                nextHref={result.page * result.pageSize < result.total ? href({ page: result.page + 1 }) : undefined}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
