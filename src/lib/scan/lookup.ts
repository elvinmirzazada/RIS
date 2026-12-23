import type { Product } from "@/generated/prisma/client";
import { type Actor, canAccessMerchant, merchantScope } from "@/lib/access";
import { prisma } from "@/lib/db";
import { searchProducts } from "@/lib/catalog/search";

export type LookupResult =
  | { kind: "match"; product: Product }
  | { kind: "candidates"; products: Product[]; total: number }
  | { kind: "none"; otherMerchants: { id: string; name: string }[] };

const CANDIDATE_LIMIT = 20;

function eanVariants(code: string): string[] {
  if (!/^\d+$/.test(code)) return [];
  if (code.length === 12) return [code, `0${code}`];
  if (code.length === 13 && code.startsWith("0")) return [code, code.slice(1)];
  return [code];
}

export async function lookupCode({
  actor,
  merchantId,
  code: rawCode,
}: {
  actor: Actor;
  merchantId: string;
  code: string;
}): Promise<LookupResult> {
  const code = rawCode.trim();
  if (!code || !(await canAccessMerchant(actor, merchantId))) return { kind: "none", otherMerchants: [] };
  const eans = eanVariants(code);

  if (eans.length > 0) {
    const byEan = await prisma.product.findMany({
      where: { merchantId, ean: { in: eans } },
      orderBy: [{ title: "asc" }, { sku: "asc" }],
    });
    if (byEan.length === 1) return { kind: "match", product: byEan[0] };
    if (byEan.length > 1) return { kind: "candidates", products: byEan, total: byEan.length };
  }

  const bySku = await prisma.product.findUnique({ where: { merchantId_sku: { merchantId, sku: code } } });
  if (bySku) return { kind: "match", product: bySku };

  const found = await searchProducts({ merchantId, query: code, page: 1, pageSize: CANDIDATE_LIMIT, includeInactive: true });
  if (found.products.length > 0) return { kind: "candidates", products: found.products, total: found.total };

  const others = await prisma.product.findMany({
    where: {
      merchantId: { not: merchantId },
      merchant: { is: merchantScope(actor) },
      OR: [{ sku: code }, ...(eans.length > 0 ? [{ ean: { in: eans } }] : [])],
    },
    select: { merchant: { select: { id: true, name: true } } },
  });
  const seen = new Map<string, { id: string; name: string }>();
  for (const o of others) seen.set(o.merchant.id, o.merchant);
  const otherMerchants = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  return { kind: "none", otherMerchants };
}
