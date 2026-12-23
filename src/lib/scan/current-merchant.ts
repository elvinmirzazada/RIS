import { cookies } from "next/headers";
import { type Actor, merchantScope } from "@/lib/access";
import { prisma } from "@/lib/db";

export const MERCHANT_COOKIE = "scan_merchant";

export async function getCurrentMerchantId(actor: Actor): Promise<string | null> {
  const scope = merchantScope(actor);
  const id = (await cookies()).get(MERCHANT_COOKIE)?.value;
  if (id) {
    const found = await prisma.merchant.findFirst({ where: { AND: [{ id }, scope] }, select: { id: true } });
    if (found) return found.id;
  }
  const all = await prisma.merchant.findMany({ where: scope, select: { id: true }, take: 2 });
  return all.length === 1 ? all[0].id : null;
}
