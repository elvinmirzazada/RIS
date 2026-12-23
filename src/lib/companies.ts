import { z } from "zod";
import { Prisma, Role } from "@/generated/prisma/client";
import { type Actor, canDeleteMerchantOrCompany, canManageCompany, companyUsers } from "@/lib/access";
import { prisma } from "@/lib/db";

const nameSchema = z.string().trim().min(1, "Name is required").max(120, "Name must be at most 120 characters");

export async function createCompany(
  actor: Actor,
  input: { name: string },
): Promise<{ ok: true; companyId: string } | { ok: false; error: string }> {
  if (actor.role !== Role.ADMIN) return { ok: false, error: "Only a platform admin can create companies" };
  const parsed = nameSchema.safeParse(input.name);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const created = await prisma.company.create({ data: { name: parsed.data }, select: { id: true } });
    return { ok: true, companyId: created.id };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: false, error: "A company with this name already exists" };
    }
    throw e;
  }
}

export async function listCompanies(
  actor: Actor,
): Promise<{ id: string; name: string; createdAt: Date; merchantCount: number; userCount: number }[]> {
  if (actor.role !== Role.ADMIN) return [];
  const rows = await prisma.company.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    include: { _count: { select: { merchants: true, users: true } } },
  });
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    createdAt: c.createdAt,
    merchantCount: c._count.merchants,
    userCount: c._count.users,
  }));
}

export async function getCompany(actor: Actor, companyId: string) {
  if (!canManageCompany(actor, companyId)) return null;
  const [company, users] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      include: { merchants: { orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true, tier: true } } },
    }),
    prisma.user.findMany({
      where: companyUsers(companyId),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, name: true, email: true, role: true, merchant: { select: { name: true } } },
    }),
  ]);
  return company ? { ...company, users: users.map(({ merchant, ...u }) => ({ ...u, merchantName: merchant?.name ?? "" })) } : null;
}

// Platform admin only. A company is deleted only when it has no merchants and no users.
export async function deleteCompanyAs(
  actor: Actor,
  companyId: string,
): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  if (!canDeleteMerchantOrCompany(actor)) return { ok: false, error: "Only a platform admin can delete a company" };
  const NOT_FOUND = "Company not found";
  const found = await prisma.company.findUnique({ where: { id: companyId || "-" }, select: { name: true } });
  if (!found) return { ok: false, error: NOT_FOUND };
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM Company WHERE id = ${companyId} FOR UPDATE`;
      const counts = await tx.company.findUnique({
        where: { id: companyId },
        select: { _count: { select: { merchants: true, users: true } } },
      });
      if (!counts) return { ok: false as const, error: NOT_FOUND };
      const { merchants, users } = counts._count;
      if (merchants > 0 || users > 0) {
        const parts = [merchants > 0 && `${merchants} merchant${merchants === 1 ? "" : "s"}`, users > 0 && `${users} user${users === 1 ? "" : "s"}`];
        return { ok: false as const, error: `${found.name} still has ${parts.filter(Boolean).join(" and ")}. Delete them first.` };
      }
      await tx.company.delete({ where: { id: companyId } });
      return { ok: true as const, name: found.name };
    }, { isolationLevel: "ReadCommitted" });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2003") return { ok: false, error: `${found.name} still has merchants or users.` };
      if (e.code === "P2025") return { ok: false, error: NOT_FOUND };
    }
    throw e;
  }
}
