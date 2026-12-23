import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

export type SearchProductsInput = {
  merchantId: string;
  query?: string;
  page?: number;
  pageSize?: number;
  includeInactive?: boolean;
};

export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function searchProducts({
  merchantId,
  query = "",
  page = 1,
  pageSize = 50,
  includeInactive = true,
}: SearchProductsInput) {
  const safePage = Math.max(1, Math.floor(page) || 1);
  const safeSize = Math.min(200, Math.max(1, Math.floor(pageSize) || 50));
  const q = query.trim();

  const base: Prisma.ProductWhereInput = { merchantId };
  if (!includeInactive) base.active = true;

  let where: Prisma.ProductWhereInput = base;
  if (q) {
    const textMatch: Prisma.ProductWhereInput = {
      ...base,
      OR: [{ sku: { startsWith: escapeLike(q) } }, { title: { contains: escapeLike(q) } }],
    };
    where = textMatch;
    if (/^\d{8,14}$/.test(q)) {
      const eanMatch: Prisma.ProductWhereInput = { ...base, ean: q };
      if ((await prisma.product.count({ where: eanMatch })) > 0) where = eanMatch;
    }
  }

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: [{ title: "asc" }, { sku: "asc" }],
      skip: (safePage - 1) * safeSize,
      take: safeSize,
    }),
  ]);

  return { products, total, page: safePage, pageSize: safeSize };
}
