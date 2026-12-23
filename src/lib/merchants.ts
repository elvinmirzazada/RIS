import { z } from "zod";
import { Prisma, Role, Tier } from "@/generated/prisma/client";
import { type Actor, canDeleteMerchantOrCompany, canManageCompany, canManageMerchant, merchantScope } from "@/lib/access";
import { prisma } from "@/lib/db";
import { DEFAULT_GRADE_ACTIONS, GRADES } from "@/lib/grades";

export type MerchantResult = { ok: true; merchantId: string } | { ok: false; error: string };

const nameSchema = z.string().trim().min(1, "Name is required").max(120, "Name must be at most 120 characters");
const tierSchema = z.enum([Tier.CHECK, Tier.PREPARE, Tier.LIST_READY], { error: "Choose a tier" });

const actionText = (g: string) =>
  z.string().trim().min(1, `Action for grade ${g} is required`).max(200, `Action for grade ${g} must be at most 200 characters`);

const createSchema = z.object({ name: nameSchema, tier: tierSchema, companyId: z.string().trim().min(1).nullish() });

const updateSchema = z.object({
  name: nameSchema,
  tier: tierSchema,
  gradeActions: z.object(
    Object.fromEntries(GRADES.map((g) => [g, actionText(g)])) as Record<(typeof GRADES)[number], z.ZodString>,
  ),
});

export const DUPLICATE_MERCHANT = "A merchant with this name already exists in this company";
const NOT_FOUND = "Merchant not found";

function isCode(e: unknown, code: string): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === code;
}

export async function createMerchantAs(
  actor: Actor,
  input: { name: string; tier: string; companyId?: string | null },
): Promise<MerchantResult> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  let companyId: string;
  if (actor.role === Role.ADMIN) {
    if (!parsed.data.companyId) return { ok: false, error: "Choose a company" };
    companyId = parsed.data.companyId;
  } else if (actor.role === Role.MERCHANT_ADMIN && actor.companyId) {
    companyId = actor.companyId;
  } else {
    return { ok: false, error: "You cannot create merchants" };
  }
  if (!canManageCompany(actor, companyId)) return { ok: false, error: "Company not found" };
  if (!(await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } }))) {
    return { ok: false, error: "Company not found" };
  }

  try {
    const created = await prisma.merchant.create({
      data: { name: parsed.data.name, tier: parsed.data.tier, companyId, gradeActions: DEFAULT_GRADE_ACTIONS },
      select: { id: true },
    });
    return { ok: true, merchantId: created.id };
  } catch (e) {
    if (isCode(e, "P2002")) return { ok: false, error: DUPLICATE_MERCHANT };
    throw e;
  }
}

export async function updateMerchantAs(
  actor: Actor,
  merchantId: string,
  input: { name: string; tier: string; gradeActions: Record<string, string> },
): Promise<MerchantResult> {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  if (!(await canManageMerchant(actor, merchantId))) return { ok: false, error: NOT_FOUND };

  const { name, tier, gradeActions } = parsed.data;
  try {
    await prisma.merchant.update({ where: { id: merchantId }, data: { name, tier, gradeActions } });
  } catch (e) {
    if (isCode(e, "P2002")) return { ok: false, error: DUPLICATE_MERCHANT };
    if (isCode(e, "P2025")) return { ok: false, error: NOT_FOUND };
    throw e;
  }
  return { ok: true, merchantId };
}

function manageableScope(actor: Actor): Prisma.MerchantWhereInput {
  return actor.role === Role.ADMIN || actor.role === Role.MERCHANT_ADMIN
    ? merchantScope(actor)
    : { id: { in: [] } };
}

export type MerchantListRow = {
  id: string;
  name: string;
  tier: Tier;
  createdAt: Date;
  companyId: string;
  companyName: string;
  activeProducts: number;
  userCount: number;
};

export async function listMerchantsFor(actor: Actor): Promise<MerchantListRow[]> {
  const where = manageableScope(actor);
  const [merchants, activeCounts] = await Promise.all([
    prisma.merchant.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      include: { company: { select: { name: true } }, _count: { select: { users: true } } },
    }),
    prisma.product.groupBy({ by: ["merchantId"], where: { active: true, merchant: { is: where } }, _count: { _all: true } }),
  ]);
  const active = new Map(activeCounts.map((c) => [c.merchantId, c._count._all]));
  return merchants.map((m) => ({
    id: m.id,
    name: m.name,
    tier: m.tier,
    createdAt: m.createdAt,
    companyId: m.companyId,
    companyName: m.company.name,
    activeProducts: active.get(m.id) ?? 0,
    userCount: m._count.users,
  }));
}

export async function getMerchantFor(actor: Actor, merchantId: string) {
  if (!(await canManageMerchant(actor, merchantId))) return null;
  return prisma.merchant.findUnique({
    where: { id: merchantId },
    include: { company: { select: { id: true, name: true } } },
  });
}

export type MerchantRemoval = { items: number; products: number; users: number };

// What deleting the merchant would take with it, for the platform admin's confirmation. Null for anyone else.
export async function getMerchantRemoval(actor: Actor, merchantId: string): Promise<MerchantRemoval | null> {
  if (!canDeleteMerchantOrCompany(actor) || !merchantId) return null;
  const m = await prisma.merchant.findUnique({
    where: { id: merchantId },
    select: { _count: { select: { items: true, products: true, users: true } } },
  });
  return m ? m._count : null;
}

// Platform admin only. A merchant with items is kept (their photos and reports depend on it) and so is one that
// still has users; its products are deleted with it. The foreign keys back this up if an item is saved meanwhile.
export async function deleteMerchantAs(
  actor: Actor,
  merchantId: string,
): Promise<{ ok: true; name: string; products: number } | { ok: false; error: string }> {
  if (!canDeleteMerchantOrCompany(actor)) return { ok: false, error: "Only a platform admin can delete a merchant" };
  const found = await prisma.merchant.findUnique({ where: { id: merchantId || "-" }, select: { name: true } });
  if (!found) return { ok: false, error: NOT_FOUND };
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM Merchant WHERE id = ${merchantId} FOR UPDATE`;
      const counts = await tx.merchant.findUnique({
        where: { id: merchantId },
        select: { _count: { select: { items: true, users: true } } },
      });
      if (!counts) return { ok: false as const, error: NOT_FOUND };
      if (counts._count.items > 0) {
        return { ok: false as const, error: `${found.name} has ${counts._count.items} saved or started items, so it cannot be deleted. Items are kept for the reports.` };
      }
      if (counts._count.users > 0) {
        return { ok: false as const, error: `${found.name} still has ${counts._count.users} user${counts._count.users === 1 ? "" : "s"}. Delete or move them first.` };
      }
      const products = await tx.product.deleteMany({ where: { merchantId } });
      await tx.merchant.delete({ where: { id: merchantId } });
      return { ok: true as const, name: found.name, products: products.count };
    }, { isolationLevel: "ReadCommitted" });
  } catch (e) {
    if (isCode(e, "P2003")) return { ok: false, error: `${found.name} has items, so it cannot be deleted.` };
    if (isCode(e, "P2025")) return { ok: false, error: NOT_FOUND };
    throw e;
  }
}
