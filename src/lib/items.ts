import { type Grade, ItemStatus, Role } from "@/generated/prisma/client";
import { type Actor, canAccessMerchant, canBrowseSavedItems, canViewSavedItem } from "@/lib/access";
import { prisma } from "@/lib/db";
import { buildChecklist, validateAnswers } from "@/lib/checklist";
import { DEFAULT_GRADE_ACTIONS, gradeActionsSchema } from "@/lib/grades";
import { gradeItem } from "@/lib/grading";
import { SHOT_TYPES, requiredShots } from "@/lib/photos/shots";
import { getPhotoStorage } from "@/lib/photos/storage";
import { dayRange, localDay } from "@/lib/time";

export type ItemResult = { ok: true; itemId: string } | { ok: false; error: string; missing?: string[] };

export const NOTE_MAX = 2000;
export const ORDER_NUMBER_MAX = 100;

// A double click or a repeated request must not record the same garment twice.
const DUPLICATE_WINDOW_MS = 10_000;
// After taking a row lock, later reads in the transaction must see what the previous lock holder committed.
// MySQL does that by default; TiDB reads from the snapshot taken when the transaction began, so read committed is set.
const LOCKED_TRANSACTION = { isolationLevel: "ReadCommitted" } as const;

const RECORDERS: Role[] = [Role.OPERATOR, Role.MERCHANT_ADMIN, Role.ADMIN];

async function loadOperator(operatorId: string): Promise<Actor | null> {
  const user = await prisma.user.findUnique({
    where: { id: operatorId },
    select: { id: true, role: true, merchantId: true, companyId: true },
  });
  return user && RECORDERS.includes(user.role) ? user : null;
}

export async function createCheckedItem(input: {
  operatorId: string;
  productId: string;
  answers: Record<string, string>;
  flaws: string[];
  note?: string;
  orderNumber?: string;
}): Promise<ItemResult> {
  const operator = await loadOperator(input.operatorId);
  if (!operator) return { ok: false, error: "Only operators can record items." };

  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product || !(await canAccessMerchant(operator, product.merchantId))) {
    return { ok: false, error: "Product not found." };
  }

  const note = input.note?.trim() || null;
  const orderNumber = input.orderNumber?.trim() || null;
  if (note && note.length > NOTE_MAX) return { ok: false, error: `Note must be at most ${NOTE_MAX} characters.` };
  if (orderNumber && orderNumber.length > ORDER_NUMBER_MAX) {
    return { ok: false, error: `Order number must be at most ${ORDER_NUMBER_MAX} characters.` };
  }

  const validated = validateAnswers(buildChecklist(product), input.answers, input.flaws);
  if (!validated.ok) return { ok: false, error: validated.error, missing: validated.missing };

  const item = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM User WHERE id = ${input.operatorId} FOR UPDATE`;
    const duplicate = await tx.item.findFirst({
      where: {
        operatorId: input.operatorId,
        productId: product.id,
        note,
        orderNumber,
        status: ItemStatus.IN_PROGRESS,
        scannedAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
      },
      select: { id: true },
    });
    if (duplicate) return duplicate;
    const created = await tx.item.create({
      data: {
        merchantId: product.merchantId,
        productId: product.id,
        operatorId: input.operatorId,
        status: ItemStatus.IN_PROGRESS,
        note,
        orderNumber,
      },
    });
    await tx.answer.createMany({
      data: validated.answers.map((a) => ({ itemId: created.id, checkName: a.checkName, result: a.result })),
    });
    return created;
  }, LOCKED_TRANSACTION);
  return { ok: true, itemId: item.id };
}

export async function createUnidentifiedItem(input: {
  operatorId: string;
  merchantId: string;
  note: string;
}): Promise<ItemResult> {
  const operator = await loadOperator(input.operatorId);
  if (!operator) return { ok: false, error: "Only operators can record items." };

  const note = input.note.trim();
  if (!note) return { ok: false, error: "Describe the garment in a note." };
  if (note.length > NOTE_MAX) return { ok: false, error: `Note must be at most ${NOTE_MAX} characters.` };

  if (!(await canAccessMerchant(operator, input.merchantId))) {
    return { ok: false, error: "Merchant not found." };
  }
  const item = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM User WHERE id = ${input.operatorId} FOR UPDATE`;
    const duplicate = await tx.item.findFirst({
      where: {
        operatorId: input.operatorId,
        merchantId: input.merchantId,
        productId: null,
        note,
        status: ItemStatus.IN_PROGRESS,
        scannedAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
      },
      select: { id: true },
    });
    if (duplicate) return duplicate;
    return tx.item.create({
      data: { merchantId: input.merchantId, operatorId: input.operatorId, status: ItemStatus.IN_PROGRESS, note },
    });
  }, LOCKED_TRANSACTION);
  return { ok: true, itemId: item.id };
}

export type ItemSummary = {
  id: string;
  scannedAt: Date;
  merchantName: string;
  productTitle: string | null;
  sku: string | null;
  size: string | null;
  colour: string | null;
};

export async function listInProgressItems(operatorId: string, limit = 10): Promise<ItemSummary[]> {
  const items = await prisma.item.findMany({
    where: { operatorId, status: ItemStatus.IN_PROGRESS },
    orderBy: [{ scannedAt: "desc" }, { id: "desc" }],
    take: limit,
    include: { merchant: { select: { name: true } }, product: { select: { title: true, sku: true, size: true, colour: true } } },
  });
  return items.map((i) => ({
    id: i.id,
    scannedAt: i.scannedAt,
    merchantName: i.merchant.name,
    productTitle: i.product?.title ?? null,
    sku: i.product?.sku ?? null,
    size: i.product?.size ?? null,
    colour: i.product?.colour ?? null,
  }));
}

export async function getItemDetails(itemId: string) {
  return prisma.item.findUnique({
    where: { id: itemId },
    include: {
      merchant: { select: { id: true, name: true } },
      product: true,
      operator: { select: { id: true, name: true } },
      answers: { select: { checkName: true, result: true } },
    },
  });
}

export type ItemDetails = NonNullable<Awaited<ReturnType<typeof getItemDetails>>>;

export type { Actor };

export function canChangeItem(actor: Actor, item: { operatorId: string }): boolean {
  return (
    actor.role === Role.ADMIN ||
    ((actor.role === Role.OPERATOR || actor.role === Role.MERCHANT_ADMIN) && actor.id === item.operatorId)
  );
}

function resolveAction(gradeActions: unknown, grade: Grade): string {
  const parsed = gradeActionsSchema.safeParse(gradeActions);
  return (parsed.success ? parsed.data : DEFAULT_GRADE_ACTIONS)[grade];
}

export type ItemProgress = {
  item: ItemDetails;
  photos: { id: string; shotType: string }[];
  requiredShots: string[];
  missingShots: string[];
  grade: Grade;
  reasons: string[];
  action: string;
};

export async function getItemProgress(input: { itemId: string; actor: Actor }): Promise<ItemProgress | null> {
  const item = await getItemDetails(input.itemId);
  if (!item || !(canChangeItem(input.actor, item) || (await canViewSavedItem(input.actor, item)))) return null;
  const [photoRows, merchant] = await Promise.all([
    prisma.photo.findMany({ where: { itemId: item.id }, select: { id: true, shotType: true } }),
    prisma.merchant.findUnique({ where: { id: item.merchantId }, select: { gradeActions: true } }),
  ]);
  const order = SHOT_TYPES.map((s) => s.value as string);
  const photos = photoRows
    .filter((p) => order.includes(p.shotType))
    .sort((a, b) => order.indexOf(a.shotType) - order.indexOf(b.shotType));
  const gradingInput = { hasProduct: item.productId !== null, answers: item.answers };
  const required = requiredShots(gradingInput);
  const have = new Set(photos.map((p) => p.shotType));
  const { grade, reasons } = gradeItem(gradingInput);
  return {
    item,
    photos,
    requiredShots: required,
    missingShots: required.filter((s) => !have.has(s)),
    grade,
    reasons,
    action: resolveAction(merchant?.gradeActions, grade),
  };
}

export async function finalizeItem(input: {
  itemId: string;
  actor: Actor;
}): Promise<{ ok: true; grade: Grade; action: string } | { ok: false; error: string; missingShots?: string[] }> {
  return prisma.$transaction(async (tx) => {
    const item = await tx.item.findUnique({
      where: { id: input.itemId },
      include: {
        answers: { select: { checkName: true, result: true } },
        photos: { select: { shotType: true } },
        merchant: { select: { gradeActions: true } },
      },
    });
    if (!item || !canChangeItem(input.actor, item)) return { ok: false as const, error: "Item not found." };
    if (item.status !== ItemStatus.IN_PROGRESS) return { ok: false as const, error: "This item is already saved." };

    const gradingInput = { hasProduct: item.productId !== null, answers: item.answers };
    const have = new Set(item.photos.map((p) => p.shotType));
    const missingShots = requiredShots(gradingInput).filter((s) => !have.has(s));
    if (missingShots.length > 0) {
      return { ok: false as const, error: "Take all the required photos before saving.", missingShots };
    }

    const { grade } = gradeItem(gradingInput);
    const action = resolveAction(item.merchant.gradeActions, grade);
    const updated = await tx.item.updateMany({
      where: { id: item.id, status: ItemStatus.IN_PROGRESS },
      data: { grade, gradeAction: action, savedAt: new Date(), status: ItemStatus.SAVED },
    });
    if (updated.count === 0) return { ok: false as const, error: "This item is already saved." };
    return { ok: true as const, grade, action };
  });
}

export async function discardItem(input: {
  itemId: string;
  actor: Actor;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const item = await prisma.item.findUnique({
    where: { id: input.itemId },
    select: { id: true, operatorId: true, status: true, photos: { select: { filePath: true } } },
  });
  if (!item || !canChangeItem(input.actor, item)) return { ok: false, error: "Item not found." };
  if (item.status !== ItemStatus.IN_PROGRESS) return { ok: false, error: "This item is already saved." };

  const storage = getPhotoStorage();
  for (const p of item.photos) await storage.delete(p.filePath);
  const deleted = await prisma.item.deleteMany({ where: { id: item.id, status: ItemStatus.IN_PROGRESS } });
  if (deleted.count === 0) return { ok: false, error: "This item is already saved." };
  return { ok: true };
}

export const SAVED_PERIODS = ["today", "yesterday", "week", "all"] as const;
export type SavedPeriod = (typeof SAVED_PERIODS)[number];

function savedWhere(merchantId: string, period: SavedPeriod, onlyOperatorId?: string) {
  const now = new Date();
  const range =
    period === "today"
      ? dayRange(localDay(now), localDay(now))
      : period === "yesterday"
        ? dayRange(localDay(now, -1), localDay(now, -1))
        : period === "week"
          ? dayRange(localDay(now, -6), localDay(now))
          : {};
  return {
    merchantId,
    status: ItemStatus.SAVED,
    ...(range.gte || range.lt ? { savedAt: range } : {}),
    ...(onlyOperatorId ? { operatorId: onlyOperatorId } : {}),
  };
}

export type SavedItemRow = {
  id: string;
  savedAt: Date;
  grade: Grade;
  productTitle: string | null;
  sku: string | null;
  size: string | null;
  merchantName: string;
  operatorName: string;
  thumbnailPhotoId: string | null;
};

// Saved items of one merchant, by any operator, for someone who may access that merchant. Null when they may not.
export async function listSavedItems(input: {
  actor: Actor;
  merchantId: string;
  period: SavedPeriod;
  onlyMine?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<{
  items: SavedItemRow[];
  total: number;
  page: number;
  pageSize: number;
  gradeCounts: Record<Grade, number>;
} | null> {
  if (!(await canBrowseSavedItems(input.actor, input.merchantId))) return null;
  const page = Math.max(1, Math.floor(input.page ?? 1) || 1);
  const pageSize = Math.min(200, Math.max(1, Math.floor(input.pageSize ?? 50) || 50));
  const where = savedWhere(input.merchantId, input.period, input.onlyMine ? input.actor.id : undefined);
  const [total, rows, grouped] = await Promise.all([
    prisma.item.count({ where }),
    prisma.item.findMany({
      where,
      orderBy: [{ savedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        product: { select: { title: true, sku: true, size: true } },
        merchant: { select: { name: true } },
        operator: { select: { name: true } },
        photos: { select: { id: true, shotType: true } },
      },
    }),
    prisma.item.groupBy({ by: ["grade"], where, _count: { _all: true } }),
  ]);
  const gradeCounts: Record<Grade, number> = { A: 0, B: 0, C: 0, D: 0, X: 0 };
  for (const g of grouped) if (g.grade) gradeCounts[g.grade] = g._count._all;
  const items = rows.map((r): SavedItemRow => {
    const thumb =
      r.photos.find((p) => p.shotType === "front") ??
      SHOT_TYPES.map((s) => r.photos.find((p) => p.shotType === s.value)).find((p) => p !== undefined);
    return {
      id: r.id,
      savedAt: r.savedAt ?? r.scannedAt,
      grade: r.grade ?? "X",
      productTitle: r.product?.title ?? null,
      sku: r.product?.sku ?? null,
      size: r.product?.size ?? null,
      merchantName: r.merchant.name,
      operatorName: r.operator.name,
      thumbnailPhotoId: thumb?.id ?? null,
    };
  });
  return { items, total, page, pageSize, gradeCounts };
}

export async function countSavedToday(actor: Actor, merchantId: string): Promise<number | null> {
  if (!(await canBrowseSavedItems(actor, merchantId))) return null;
  return prisma.item.count({ where: savedWhere(merchantId, "today") });
}

// Title of a saved item the actor may view, for the status line after saving.
export async function getSavedItemLabel(actor: Actor, itemId: string): Promise<string | null> {
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    select: { status: true, merchantId: true, product: { select: { title: true } } },
  });
  if (!item || !(await canViewSavedItem(actor, item))) return null;
  return item.product?.title ?? "Unidentified garment";
}
