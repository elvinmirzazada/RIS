import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { newTestTag } from "@/lib/test-helpers";

// Behaviour the hosted database (TiDB) must share with MySQL: the Better Auth rate-limit table, unique keys and JSON columns.
const tag = newTestTag();

afterAll(async () => {
  await prisma.rateLimit.deleteMany({ where: { key: { contains: tag } } });
  await prisma.company.deleteMany({ where: { name: { contains: tag } } });
  await prisma.$disconnect();
});

describe("database compatibility", () => {
  it("stores a rate-limit counter with a 64-bit timestamp and enforces the unique key", async () => {
    const key = `${tag}|127.0.0.1|/sign-in/email`;
    const lastRequest = BigInt(Date.now());
    await prisma.rateLimit.create({ data: { key, count: 1, lastRequest } });
    await prisma.rateLimit.update({ where: { key }, data: { count: 2 } });
    const row = await prisma.rateLimit.findUniqueOrThrow({ where: { key } });
    expect(row).toMatchObject({ count: 2, lastRequest });
    await expect(prisma.rateLimit.create({ data: { key, count: 1, lastRequest } })).rejects.toMatchObject({ code: "P2002" });
  });

  it("round-trips a JSON column", async () => {
    const company = await prisma.company.create({ data: { name: `Json ${tag}` } });
    const merchant = await prisma.merchant.create({
      data: { name: `Json ${tag}`, companyId: company.id, gradeActions: { A: "Restock", B: "Outlet" } },
    });
    const read = await prisma.merchant.findUniqueOrThrow({ where: { id: merchant.id } });
    expect(read.gradeActions).toEqual({ A: "Restock", B: "Outlet" });
    await prisma.merchant.delete({ where: { id: merchant.id } });
  });
});
