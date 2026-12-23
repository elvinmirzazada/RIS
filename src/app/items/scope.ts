import { listAccessibleMerchants } from "@/lib/access";
import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/session";

type Named = { id: string; name: string; companyName?: string };

export type Scope =
  | { kind: "merchant"; merchant: Named; merchants: Named[] | null }
  | { kind: "pick"; merchants: Named[]; unknown: boolean }
  | { kind: "none" };

type Param = string | string[] | undefined;

export async function resolveScope(user: SessionUser, merchantParam: Param): Promise<Scope> {
  if (user.role === "MERCHANT") {
    if (!user.merchantId) return { kind: "none" };
    const merchant = await prisma.merchant.findUnique({
      where: { id: user.merchantId },
      select: { id: true, name: true },
    });
    return merchant ? { kind: "merchant", merchant, merchants: null } : { kind: "none" };
  }
  if (user.role !== "ADMIN" && user.role !== "MERCHANT_ADMIN") return { kind: "none" };

  const merchants = await listAccessibleMerchants(user);
  const id = (Array.isArray(merchantParam) ? merchantParam[0] : merchantParam)?.trim();
  const merchant = id ? merchants.find((m) => m.id === id) : undefined;
  if (merchant) return { kind: "merchant", merchant, merchants };
  if (!id && user.role === "MERCHANT_ADMIN" && merchants.length === 1) return { kind: "merchant", merchant: merchants[0], merchants };
  return { kind: "pick", merchants, unknown: Boolean(id) };
}
