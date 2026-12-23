import { Grade, ItemStatus, type Prisma } from "@/generated/prisma/client";
import { escapeLike } from "@/lib/catalog/search";
import { buildChecklist, FLAW_TYPES, FLAWS_CHECK } from "@/lib/checklist";
import { toCsv } from "@/lib/csv";
import { prisma } from "@/lib/db";
import { gradeItem } from "@/lib/grading";
import { SHOT_TYPES } from "@/lib/photos/shots";
import { dayRange, toIsoWithOffset } from "@/lib/time";

export type ItemFilters = { grades: Grade[]; from?: string; to?: string; query?: string };

const GRADE_ORDER: Grade[] = [Grade.A, Grade.B, Grade.C, Grade.D, Grade.X];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const EXPORT_LIMIT = 50_000;
const EXPORT_BATCH = 500;

type Params = Record<string, string | string[] | undefined>;

function validDay(value: string | undefined): string | undefined {
  if (!value || !DAY.test(value)) return undefined;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? undefined : value;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseItemFilters(params: Params): ItemFilters {
  const raw = params.grade === undefined ? [] : Array.isArray(params.grade) ? params.grade : [params.grade];
  const wanted = new Set(raw.flatMap((v) => v.split(",")).map((v) => v.trim().toUpperCase()));
  const grades = GRADE_ORDER.filter((g) => wanted.has(g));

  let from = validDay(first(params.from));
  let to = validDay(first(params.to));
  if (from && to && from > to) [from, to] = [to, from];

  const q = first(params.q)?.trim().slice(0, 100);
  const filters: ItemFilters = { grades };
  if (from) filters.from = from;
  if (to) filters.to = to;
  if (q) filters.query = q;
  return filters;
}

export function filtersToQuery(filters: ItemFilters, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams();
  if (filters.grades.length > 0) p.set("grade", GRADE_ORDER.filter((g) => filters.grades.includes(g)).join(","));
  if (filters.from) p.set("from", filters.from);
  if (filters.to) p.set("to", filters.to);
  if (filters.query) p.set("q", filters.query);
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return p.toString();
}

function buildWhere(
  merchantId: string,
  filters: ItemFilters,
  options: { withGrades: boolean } = { withGrades: true },
): Prisma.ItemWhereInput {
  const where: Prisma.ItemWhereInput = { merchantId, status: ItemStatus.SAVED };
  if (options.withGrades && filters.grades.length > 0) where.grade = { in: filters.grades };
  const range = dayRange(filters.from, filters.to);
  if (range.gte || range.lt) where.savedAt = range;
  if (filters.query) {
    const q = escapeLike(filters.query);
    where.OR = [
      { product: { is: { sku: { startsWith: q } } } },
      { product: { is: { title: { contains: q } } } },
      { orderNumber: { startsWith: q } },
    ];
  }
  return where;
}

const ORDER: Prisma.ItemOrderByWithRelationInput[] = [{ savedAt: "desc" }, { id: "desc" }];

export type MerchantItemRow = {
  id: string;
  savedAt: Date;
  grade: Grade;
  gradeAction: string | null;
  productTitle: string | null;
  sku: string | null;
  size: string | null;
  colour: string | null;
  orderNumber: string | null;
  thumbnailPhotoId: string | null;
  photoCount: number;
};

export async function listMerchantItems(input: {
  merchantId: string;
  filters: ItemFilters;
  page?: number;
  pageSize?: number;
}): Promise<{
  items: MerchantItemRow[];
  total: number;
  page: number;
  pageSize: number;
  gradeCounts: Record<Grade, number>;
}> {
  const page = Math.max(1, Math.floor(input.page ?? 1) || 1);
  const pageSize = Math.min(200, Math.max(1, Math.floor(input.pageSize ?? 50) || 50));
  const where = buildWhere(input.merchantId, input.filters);

  const [total, rows, grouped] = await Promise.all([
    prisma.item.count({ where }),
    prisma.item.findMany({
      where,
      orderBy: ORDER,
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { product: true, photos: { select: { id: true, shotType: true } } },
    }),
    prisma.item.groupBy({
      by: ["grade"],
      where: buildWhere(input.merchantId, input.filters, { withGrades: false }),
      _count: { _all: true },
    }),
  ]);

  const gradeCounts: Record<Grade, number> = { A: 0, B: 0, C: 0, D: 0, X: 0 };
  for (const g of grouped) if (g.grade) gradeCounts[g.grade] = g._count._all;

  const items = rows.map((row): MerchantItemRow => {
    const thumb =
      row.photos.find((p) => p.shotType === "front") ??
      SHOT_TYPES.map((s) => row.photos.find((p) => p.shotType === s.value)).find((p) => p !== undefined);
    return {
      id: row.id,
      savedAt: row.savedAt ?? row.scannedAt,
      grade: row.grade ?? Grade.X,
      gradeAction: row.gradeAction,
      productTitle: row.product?.title ?? null,
      sku: row.product?.sku ?? null,
      size: row.product?.size ?? null,
      colour: row.product?.colour ?? null,
      orderNumber: row.orderNumber,
      thumbnailPhotoId: thumb?.id ?? null,
      photoCount: row.photos.length,
    };
  });

  return { items, total, page, pageSize, gradeCounts };
}

export type MerchantItemDetail = {
  id: string;
  merchantId: string;
  merchantName: string;
  grade: Grade;
  gradeAction: string | null;
  savedAt: Date;
  scannedAt: Date;
  orderNumber: string | null;
  note: string | null;
  operatorName: string;
  product: {
    id: string;
    sku: string;
    ean: string | null;
    title: string;
    size: string | null;
    colour: string | null;
    brand: string | null;
    material: string | null;
    photoLinks: string[];
  } | null;
  answers: { checkName: string; label: string; result: string; resultLabel: string }[];
  flaws: string[];
  reasons: string[];
  photos: { id: string; shotType: string; label: string }[];
};

function flawLabels(result: string): string[] {
  return result
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => FLAW_TYPES.find((f) => f.value === v)?.label ?? v);
}

export async function getMerchantItem(input: { merchantId: string; itemId: string }): Promise<MerchantItemDetail | null> {
  const item = await prisma.item.findFirst({
    where: { id: input.itemId, merchantId: input.merchantId, status: ItemStatus.SAVED },
    include: { merchant: true, product: true, operator: true, answers: true, photos: true },
  });
  if (!item) return null;

  const checklist = item.product ? buildChecklist(item.product) : [];
  const flawsAnswer = item.answers.find((a) => a.checkName === FLAWS_CHECK);
  const rest = item.answers.filter((a) => a.checkName !== FLAWS_CHECK);
  const position = (name: string) => {
    const i = checklist.findIndex((c) => c.name === name);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  const answers = [...rest]
    .sort((a, b) => position(a.checkName) - position(b.checkName))
    .map((a) => {
      const def = checklist.find((c) => c.name === a.checkName);
      return {
        checkName: a.checkName,
        label: def?.label ?? a.checkName,
        result: a.result,
        resultLabel: def?.options.find((o) => o.value === a.result)?.label ?? a.result,
      };
    });

  const photos = SHOT_TYPES.flatMap((s) =>
    item.photos.filter((p) => p.shotType === s.value).map((p) => ({ id: p.id, shotType: s.value, label: s.label })),
  );

  const p = item.product;
  return {
    id: item.id,
    merchantId: item.merchantId,
    merchantName: item.merchant.name,
    grade: item.grade ?? Grade.X,
    gradeAction: item.gradeAction,
    savedAt: item.savedAt ?? item.scannedAt,
    scannedAt: item.scannedAt,
    orderNumber: item.orderNumber,
    note: item.note,
    operatorName: item.operator.name,
    product: p
      ? {
          id: p.id,
          sku: p.sku,
          ean: p.ean,
          title: p.title,
          size: p.size,
          colour: p.colour,
          brand: p.brand,
          material: p.material,
          photoLinks: Array.isArray(p.photoLinks) ? p.photoLinks.filter((l): l is string => typeof l === "string") : [],
        }
      : null,
    answers,
    flaws: flawsAnswer ? flawLabels(flawsAnswer.result) : [],
    reasons: gradeItem({ hasProduct: item.productId !== null, answers: item.answers }).reasons,
    photos,
  };
}

export const EXPORT_HEADERS = [
  "Saved at",
  "Item ID",
  "Grade",
  "Action",
  "Reasons",
  "SKU",
  "EAN",
  "Title",
  "Size",
  "Colour",
  "Brand",
  "Order number",
  "Note",
  "Flaws",
  "Operator",
  ...SHOT_TYPES.map((s) => `Photo: ${s.label}`),
];

export async function exportMerchantItems(input: {
  merchantId: string;
  filters: ItemFilters;
  baseUrl: string;
}): Promise<{ csv: string; rowCount: number; truncated: boolean }> {
  const where = buildWhere(input.merchantId, input.filters);
  const baseUrl = input.baseUrl.replace(/\/+$/, "");
  const rows: (string | null)[][] = [EXPORT_HEADERS];
  let fetched = 0;
  let truncated = false;

  while (fetched <= EXPORT_LIMIT) {
    const batch = await prisma.item.findMany({
      where,
      orderBy: ORDER,
      skip: fetched,
      take: Math.min(EXPORT_BATCH, EXPORT_LIMIT + 1 - fetched),
      include: { product: true, operator: { select: { name: true } }, answers: true, photos: true },
    });
    if (batch.length === 0) break;
    for (const item of batch) {
      if (rows.length - 1 >= EXPORT_LIMIT) {
        truncated = true;
        break;
      }
      const flaws = item.answers.find((a) => a.checkName === FLAWS_CHECK);
      const reasons = gradeItem({ hasProduct: item.productId !== null, answers: item.answers }).reasons;
      rows.push([
        toIsoWithOffset(item.savedAt ?? item.scannedAt),
        item.id,
        item.grade,
        item.gradeAction,
        reasons.join("; "),
        item.product?.sku ?? null,
        item.product?.ean ?? null,
        item.product?.title ?? null,
        item.product?.size ?? null,
        item.product?.colour ?? null,
        item.product?.brand ?? null,
        item.orderNumber,
        item.note,
        flaws ? flawLabels(flaws.result).join("; ") : null,
        item.operator.name,
        ...SHOT_TYPES.map((s) => {
          const photo = item.photos.find((p) => p.shotType === s.value);
          return photo ? `${baseUrl}/photos/${photo.id}` : null;
        }),
      ]);
    }
    fetched += batch.length;
    if (truncated) break;
  }

  return { csv: toCsv(rows), rowCount: rows.length - 1, truncated };
}
