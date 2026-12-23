import { AppLink } from "@/components/ui/link-progress";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Product } from "@/generated/prisma/client";
import { listAccessibleMerchants } from "@/lib/access";
import { countSavedToday, getSavedItemLabel, listInProgressItems } from "@/lib/items";
import { getCurrentMerchantId } from "@/lib/scan/current-merchant";
import { lookupCode, type LookupResult } from "@/lib/scan/lookup";
import { requireRole } from "@/lib/session";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { CameraScanner } from "./camera-scanner";
import { MerchantSelect } from "./merchant-select";
import { ScanInput } from "./scan-input";

function firstPhoto(photoLinks: unknown): string | null {
  const parsed = z.array(z.string()).safeParse(photoLinks);
  return parsed.success && parsed.data.length > 0 ? parsed.data[0] : null;
}

function CandidateRow({ product }: { product: Product }) {
  const photo = firstPhoto(product.photoLinks);
  const details = [product.size, product.colour].filter(Boolean).join(", ");
  return (
    <li>
      <AppLink
        href={`/scan/check/${product.id}`}
        className="flex min-h-20 items-center gap-4 rounded-card border border-line bg-surface p-3 shadow-card hover:bg-sunken"
      >
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" loading="lazy" className="size-16 shrink-0 rounded-control border border-line object-cover" />
        ) : (
          <div className="size-16 shrink-0 rounded-control border border-line bg-sunken" />
        )}
        <div className="flex min-w-0 flex-col text-base">
          <span className="text-lg font-semibold">
            {product.title}
            {!product.active && <Badge className="ml-2 align-middle">Inactive</Badge>}
          </span>
          <span className="break-words text-base text-muted">
            SKU {product.sku}
            {product.ean ? ` · EAN ${product.ean}` : ""}
            {details ? ` · ${details}` : ""}
          </span>
        </div>
      </AppLink>
    </li>
  );
}

function Result({ code, result }: { code: string; result: Exclude<LookupResult, { kind: "match" }> }) {
  if (result.kind === "candidates") {
    return (
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Pick the product</h2>
        <ul className="flex flex-col gap-2">
          {result.products.map((p) => (
            <CandidateRow key={p.id} product={p} />
          ))}
        </ul>
        {result.total > result.products.length && (
          <p className="text-base text-muted">
            Showing {result.products.length} of {result.total}, type more to narrow.
          </p>
        )}
      </section>
    );
  }
  return (
    <Alert tone="danger" live className="flex flex-col gap-3 p-4">
      <p className="text-lg font-semibold">No product found for {code}</p>
      {result.otherMerchants.length > 0 && (
        <p className="font-normal">
          This code is in the catalog of {result.otherMerchants.map((m) => m.name).join(", ")}. Check the selected
          merchant.
        </p>
      )}
      <ButtonLink href={`/scan/unidentified?code=${encodeURIComponent(code)}`} variant="primary" size="lg">
        Record as unidentified
      </ButtonLink>
    </Alert>
  );
}

export default async function ScanPage({ searchParams }: PageProps<"/scan">) {
  const user = await requireRole("OPERATOR", "MERCHANT_ADMIN", "ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const sp = await searchParams;
  const rawCode = Array.isArray(sp.code) ? sp.code[0] : sp.code;
  const code = (rawCode ?? "").trim();

  const rawSaved = Array.isArray(sp.saved) ? sp.saved[0] : sp.saved;

  const [merchants, merchantId, inProgress] = await Promise.all([
    listAccessibleMerchants(user),
    getCurrentMerchantId(user),
    listInProgressItems(user.id),
  ]);
  const [savedToday, savedLabel] = await Promise.all([
    merchantId ? countSavedToday(user, merchantId) : null,
    rawSaved ? getSavedItemLabel(user, rawSaved.slice(0, 64)) : null,
  ]);

  const found: LookupResult | null = code && merchantId ? await lookupCode({ actor: user, merchantId, code }) : null;
  if (found?.kind === "match") redirect(`/scan/check/${found.product.id}`);
  const result = found;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <PageHeader title="Scan" />
      {savedLabel && (
        <Alert tone="success" live className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>Saved: {savedLabel}.</span>
          <AppLink href={`/scan/items/${rawSaved}`} className="font-semibold underline underline-offset-2">View item</AppLink>
        </Alert>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-4">
            {merchants.length === 0 ? (
              <Alert tone="danger">There are no merchants you can scan for yet. Please contact your administrator.</Alert>
            ) : (
              <MerchantSelect merchants={merchants} currentId={merchantId} />
            )}
            <div className="flex flex-col gap-3">
              <ScanInput defaultValue={code} disabled={!merchantId} />
              <CameraScanner disabled={!merchantId} />
              {!merchantId && merchants.length > 0 && (
                <p className="text-base text-muted">Choose a merchant to start scanning.</p>
              )}
            </div>
          </Card>

          {result && <Result code={code} result={result} />}

          {result?.kind !== "none" && (
            <ButtonLink href="/scan/unidentified" variant="quiet" size="lg" className="w-full justify-start px-0 underline underline-offset-2 sm:w-fit">
              Record as unidentified
            </ButtonLink>
          )}
        </div>

        <section aria-labelledby="in-progress" className="flex flex-col gap-3">
          <h2 id="in-progress" className="text-xl font-semibold">In progress</h2>
          {savedToday !== null && (
            <p className="text-base">
              <AppLink href="/scan/saved" className="font-semibold underline underline-offset-2">Saved today: {savedToday}</AppLink>
            </p>
          )}
          {inProgress.length === 0 ? (
            <EmptyState title="Nothing in progress." />
          ) : (
            <ul className="flex flex-col gap-2">
              {inProgress.map((i) => (
                <li key={i.id}>
                  <AppLink
                    href={`/scan/items/${i.id}`}
                    className="flex min-h-touch-lg flex-col justify-center gap-0.5 rounded-card border border-line bg-surface px-4 py-3 shadow-card hover:bg-sunken"
                  >
                    <span className="text-lg font-semibold">{i.productTitle ?? "Unidentified"}</span>
                    <span className="text-base text-muted">
                      {i.merchantName} · {i.scannedAt.toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}
                    </span>
                  </AppLink>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
