import { Grade, ItemStatus, type Tier } from "@/generated/prisma/client";
import { toCsv } from "@/lib/csv";
import { type Actor, merchantScope } from "@/lib/access";
import { prisma } from "@/lib/db";
import { monthRange } from "@/lib/time";

export type UsageRow = {
  merchantId: string;
  merchantName: string;
  tier: Tier;
  total: number;
  byGrade: Record<Grade, number>;
  unidentified: number;
};

export type Usage = {
  month: string;
  rows: UsageRow[];
  totals: Omit<UsageRow, "merchantId" | "merchantName" | "tier">;
};

const emptyGrades = (): Record<Grade, number> => ({ A: 0, B: 0, C: 0, D: 0, X: 0 });

export async function getUsage(month: string, actor: Actor): Promise<Usage> {
  const range = monthRange(month);
  const scope = merchantScope(actor);
  const where = { status: ItemStatus.SAVED, savedAt: range, merchant: { is: scope } };
  const [merchants, byGrade, unidentified] = await Promise.all([
    prisma.merchant.findMany({ where: scope, orderBy: { name: "asc" } }),
    prisma.item.groupBy({ by: ["merchantId", "grade"], where, _count: { _all: true } }),
    prisma.item.groupBy({ by: ["merchantId"], where: { ...where, productId: null }, _count: { _all: true } }),
  ]);

  const rows = merchants.map((m): UsageRow => {
    const grades = emptyGrades();
    for (const g of byGrade) if (g.merchantId === m.id && g.grade) grades[g.grade] += g._count._all;
    return {
      merchantId: m.id,
      merchantName: m.name,
      tier: m.tier,
      total: Object.values(grades).reduce((a, b) => a + b, 0),
      byGrade: grades,
      unidentified: unidentified.find((u) => u.merchantId === m.id)?._count._all ?? 0,
    };
  });

  const totals = { total: 0, byGrade: emptyGrades(), unidentified: 0 };
  for (const r of rows) {
    totals.total += r.total;
    totals.unidentified += r.unidentified;
    for (const g of Object.keys(totals.byGrade) as Grade[]) totals.byGrade[g] += r.byGrade[g];
  }
  return { month, rows, totals };
}

export const USAGE_HEADERS = ["Month", "Merchant", "Tier", "Total", "A", "B", "C", "D", "X", "Unidentified"];

export function usageToCsv(usage: Usage): string {
  const line = (name: string, tier: string, r: Usage["totals"]) => [
    usage.month, name, tier, r.total, r.byGrade.A, r.byGrade.B, r.byGrade.C, r.byGrade.D, r.byGrade.X, r.unidentified,
  ];
  return toCsv([
    USAGE_HEADERS,
    ...usage.rows.map((r) => line(r.merchantName, r.tier, r)),
    line("Total", "", usage.totals),
  ]);
}
