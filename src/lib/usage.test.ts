import { randomBytes } from "node:crypto";
import "dotenv/config";
import { parse } from "csv-parse/sync";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Grade, ItemStatus, Role, Tier } from "@/generated/prisma/client";
import { type Actor } from "@/lib/access";
import { prisma } from "@/lib/db";
import { createTestMerchant, cleanupTag, newTestTag } from "@/lib/test-helpers";
import { createUser } from "@/lib/users";
import { getUsage, usageToCsv, USAGE_HEADERS } from "./usage";

const admin: Actor = { id: "admin", role: Role.ADMIN, merchantId: null, companyId: null };
const tag = newTestTag();
let u1: string;
let u2: string;
let u3: string;
let operatorId: string;

async function item(merchantId: string, grade: Grade | null, savedAt: string | null, opts: { productId?: string; status?: ItemStatus } = {}) {
  await prisma.item.create({
    data: {
      merchantId,
      operatorId,
      productId: opts.productId ?? null,
      grade,
      status: opts.status ?? ItemStatus.SAVED,
      savedAt: savedAt ? new Date(savedAt) : null,
    },
  });
}

beforeAll(async () => {
  u1 = (await createTestMerchant({ name: `US1 ${tag}`, gradeActions: {}, tier: Tier.CHECK })).id;
  u2 = (await createTestMerchant({ name: `US2 ${tag}`, gradeActions: {}, tier: Tier.PREPARE })).id;
  u3 = (await createTestMerchant({ name: `US3 ${tag}`, gradeActions: {}, tier: Tier.LIST_READY })).id;
  const u = await createUser({
    email: `us-op-${tag}@example.test`,
    name: `Operator ${tag}`,
    role: Role.OPERATOR,
    password: randomBytes(18).toString("base64url"),
  });
  if (!u.ok) throw new Error(u.error);
  operatorId = u.userId;
  const p = (await prisma.product.create({ data: { merchantId: u1, sku: `US-${tag}`, title: "T", photoLinks: [], expectedParts: [] } })).id;
  const p2 = (await prisma.product.create({ data: { merchantId: u2, sku: `US-${tag}`, title: "T", photoLinks: [], expectedParts: [] } })).id;

  await item(u1, Grade.A, "2027-01-10T10:00:00Z", { productId: p });
  await item(u1, Grade.B, "2027-01-10T10:00:00Z", { productId: p }); // placeholder replaced below
  await item(u1, Grade.X, "2027-01-15T10:00:00Z");
  await item(u1, Grade.A, "2026-12-31T22:30:00Z", { productId: p }); // 00:30 on 1 Jan local: in January
  await item(u1, Grade.A, "2027-01-31T22:30:00Z", { productId: p }); // 1 Feb local: out
  await item(u1, Grade.A, "2027-01-12T10:00:00Z", { productId: p, status: ItemStatus.IN_PROGRESS });
  await item(u2, Grade.C, "2027-01-20T10:00:00Z", { productId: p2 });
});

afterAll(async () => {
  await cleanupTag(tag);
  await prisma.$disconnect();
});

describe("getUsage", () => {
  it("counts per merchant, grade and unidentified for the month", async () => {
    const usage = await getUsage("2027-01", admin);
    expect(usage.month).toBe("2027-01");
    const r1 = usage.rows.find((r) => r.merchantId === u1)!;
    expect(r1).toMatchObject({ merchantName: `US1 ${tag}`, tier: "CHECK", total: 4, unidentified: 1 });
    expect(r1.byGrade).toEqual({ A: 2, B: 1, C: 0, D: 0, X: 1 });
    const r2 = usage.rows.find((r) => r.merchantId === u2)!;
    expect(r2).toMatchObject({ tier: "PREPARE", total: 1, unidentified: 0 });
    expect(r2.byGrade).toEqual({ A: 0, B: 0, C: 1, D: 0, X: 0 });
  });
  it("shows a merchant with no items as zeros and orders by name", async () => {
    const usage = await getUsage("2027-01", admin);
    const r3 = usage.rows.find((r) => r.merchantId === u3)!;
    expect(r3).toMatchObject({ tier: "LIST_READY", total: 0, unidentified: 0 });
    expect(r3.byGrade).toEqual({ A: 0, B: 0, C: 0, D: 0, X: 0 });
    const mine = usage.rows.filter((r) => [u1, u2, u3].includes(r.merchantId)).map((r) => r.merchantId);
    expect(mine).toEqual([u1, u2, u3]);
  });
  it("puts the boundary item in February", async () => {
    const feb = await getUsage("2027-02", admin);
    expect(feb.rows.find((r) => r.merchantId === u1)!.total).toBe(1);
  });
  it("totals add up over all rows", async () => {
    const usage = await getUsage("2027-01", admin);
    expect(usage.totals.total).toBe(usage.rows.reduce((s, r) => s + r.total, 0));
    expect(usage.totals.unidentified).toBe(usage.rows.reduce((s, r) => s + r.unidentified, 0));
    expect(usage.totals.byGrade.A).toBe(usage.rows.reduce((s, r) => s + r.byGrade.A, 0));
    expect(usage.totals.total).toBeGreaterThanOrEqual(5);
  });
  it("rejects an invalid month", async () => {
    await expect(getUsage("2027-13", admin)).rejects.toThrow(/Invalid month/);
  });
});

describe("usageToCsv", () => {
  it("has the header, a row per merchant and a total row, with the month first", async () => {
    const usage = await getUsage("2027-01", admin);
    const rows: string[][] = parse(usageToCsv(usage), { bom: true });
    expect(rows[0]).toEqual(USAGE_HEADERS);
    expect(rows).toHaveLength(usage.rows.length + 2);
    expect(rows.every((r) => r[0] === (r === rows[0] ? "Month" : "2027-01"))).toBe(true);
    expect(rows.find((r) => r[1] === `US1 ${tag}`)).toEqual(["2027-01", `US1 ${tag}`, "CHECK", "4", "2", "1", "0", "0", "1", "1"]);
    const total = rows[rows.length - 1];
    expect(total[1]).toBe("Total");
    expect(total[3]).toBe(String(usage.totals.total));
  });
});
