import { ItemStatus, type Prisma, Role } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

export type Actor = { id: string; role: Role; merchantId: string | null; companyId: string | null };

const NOTHING = { id: { in: [] as string[] } };

export function merchantScope(actor: Actor): Prisma.MerchantWhereInput {
  switch (actor.role) {
    case Role.ADMIN:
      return {};
    case Role.MERCHANT_ADMIN:
      return actor.companyId ? { companyId: actor.companyId } : NOTHING;
    case Role.OPERATOR:
      return actor.companyId ? { companyId: actor.companyId } : {};
    case Role.MERCHANT:
      return actor.merchantId ? { id: actor.merchantId } : NOTHING;
    default:
      return NOTHING;
  }
}

export async function listAccessibleMerchants(
  actor: Actor,
): Promise<{ id: string; name: string; companyId: string; companyName: string }[]> {
  const rows = await prisma.merchant.findMany({
    where: merchantScope(actor),
    select: { id: true, name: true, companyId: true, company: { select: { name: true } } },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return rows.map((m) => ({ id: m.id, name: m.name, companyId: m.companyId, companyName: m.company.name }));
}

export async function canAccessMerchant(actor: Actor, merchantId: string): Promise<boolean> {
  if (!merchantId) return false;
  const found = await prisma.merchant.findFirst({
    where: { AND: [{ id: merchantId }, merchantScope(actor)] },
    select: { id: true },
  });
  return found !== null;
}

export async function canManageMerchant(actor: Actor, merchantId: string): Promise<boolean> {
  if (!merchantId) return false;
  if (actor.role === Role.ADMIN) {
    return (await prisma.merchant.findUnique({ where: { id: merchantId }, select: { id: true } })) !== null;
  }
  if (actor.role !== Role.MERCHANT_ADMIN || !actor.companyId) return false;
  const found = await prisma.merchant.findFirst({
    where: { id: merchantId, companyId: actor.companyId },
    select: { id: true },
  });
  return found !== null;
}

// Read-only access to a saved item and its photos: any saved item of a merchant the actor can access,
// whoever saved it. Changing or discarding stays with canChangeItem.
export async function canViewSavedItem(
  actor: Actor,
  item: { status: ItemStatus; merchantId: string },
): Promise<boolean> {
  return item.status === ItemStatus.SAVED && (await canBrowseSavedItems(actor, item.merchantId));
}

// The scan-area roles may list and open every saved item of a merchant they can access.
export async function canBrowseSavedItems(actor: Actor, merchantId: string): Promise<boolean> {
  if (actor.role !== Role.OPERATOR && actor.role !== Role.MERCHANT_ADMIN && actor.role !== Role.ADMIN) return false;
  return canAccessMerchant(actor, merchantId);
}

export function canManageCompany(actor: Actor, companyId: string): boolean {
  if (actor.role === Role.ADMIN) return true;
  return actor.role === Role.MERCHANT_ADMIN && actor.companyId !== null && actor.companyId === companyId;
}

// Everyone who belongs to the company: its own users and the viewers of its merchants.
export function companyUsers(companyId: string): Prisma.UserWhereInput {
  return { OR: [{ companyId }, { merchant: { is: { companyId } } }] };
}

export function userScope(actor: Actor): Prisma.UserWhereInput {
  switch (actor.role) {
    case Role.ADMIN:
      return {};
    case Role.MERCHANT_ADMIN:
      return actor.companyId ? companyUsers(actor.companyId) : NOTHING;
    default:
      return NOTHING;
  }
}

export function assignableRoles(actor: Actor): Role[] {
  if (actor.role === Role.ADMIN) return [Role.ADMIN, Role.MERCHANT_ADMIN, Role.OPERATOR, Role.MERCHANT];
  if (actor.role === Role.MERCHANT_ADMIN) return [Role.MERCHANT_ADMIN, Role.OPERATOR, Role.MERCHANT];
  return [];
}

// Users the actor may disable, enable, reset or delete: everyone for a platform admin; for a merchant admin the
// users in userScope except platform admins (a platform admin has no company, so userScope already excludes them;
// the explicit condition keeps the rule if that ever changes).
export function manageableUserScope(actor: Actor): Prisma.UserWhereInput {
  switch (actor.role) {
    case Role.ADMIN:
      return {};
    case Role.MERCHANT_ADMIN:
      return actor.companyId ? { AND: [userScope(actor), { role: { not: Role.ADMIN } }] } : NOTHING;
    default:
      return NOTHING;
  }
}

// A user outside the actor's reach and a missing user are indistinguishable: both return null.
export async function findManageableUser(actor: Actor, userId: string) {
  if (!userId) return null;
  return prisma.user.findFirst({
    where: { AND: [{ id: userId }, manageableUserScope(actor)] },
    select: { id: true, role: true, disabled: true },
  });
}

// Only a platform admin removes merchants and companies.
export function canDeleteMerchantOrCompany(actor: Actor): boolean {
  return actor.role === Role.ADMIN;
}
