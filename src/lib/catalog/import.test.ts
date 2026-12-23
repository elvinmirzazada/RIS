import { randomBytes } from "node:crypto";
import "dotenv/config";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createTestMerchant, deleteTestMerchants, cleanupTag, newTestTag } from "@/lib/test-helpers";
import { createUser } from "@/lib/users";
import { importCatalog } from "./import";

const tag = newTestTag();
const merchantIds: string[] = [];
let operatorId: string | undefined;

async function newMerchant() {
  const m = await createTestMerchant({ name: `Import ${tag} ${merchantIds.length}`, gradeActions: {} });
  merchantIds.push(m.id);
  return m.id;
}

const csv = (...lines: string[]) => ["sku,title,ean", ...lines].join("\n") + "\n";

afterEach(async () => {
  await prisma.item.deleteMany({ where: { merchantId: { in: merchantIds } } });
  await prisma.product.deleteMany({ where: { merchantId: { in: merchantIds } } });
  await deleteTestMerchants(merchantIds);
  merchantIds.length = 0;
});

afterAll(async () => {
  await cleanupTag(tag);
  await prisma.$disconnect();
});

describe("importCatalog", () => {
  it("inserts every row on the first import", async () => {
    const id = await newMerchant();
    const r = await importCatalog(id, csv("A,Shirt,", "B,Pants,12345678", "C,Hat,"));
    expect(r).toEqual({ ok: true, added: 3, updated: 0, deactivated: 0, total: 3 });
    expect(await prisma.product.count({ where: { merchantId: id, active: true } })).toBe(3);
  });

  it("updates changed rows and deactivates removed ones without deleting", async () => {
    const id = await newMerchant();
    await importCatalog(id, csv("A,Shirt,", "B,Pants,", "C,Hat,"));
    const r = await importCatalog(id, csv("A,Shirt,", "B,Trousers,"));
    expect(r).toEqual({ ok: true, added: 0, updated: 1, deactivated: 1, total: 2 });
    const c = await prisma.product.findUniqueOrThrow({ where: { merchantId_sku: { merchantId: id, sku: "C" } } });
    expect(c.active).toBe(false);
    const b = await prisma.product.findUniqueOrThrow({ where: { merchantId_sku: { merchantId: id, sku: "B" } } });
    expect(b.title).toBe("Trousers");
  });

  it("reactivates a re-added sku", async () => {
    const id = await newMerchant();
    await importCatalog(id, csv("A,Shirt,", "B,Pants,"));
    await importCatalog(id, csv("A,Shirt,"));
    const r = await importCatalog(id, csv("A,Shirt,", "B,Pants,"));
    expect(r).toMatchObject({ ok: true, added: 0, updated: 1, deactivated: 0 });
    const b = await prisma.product.findUniqueOrThrow({ where: { merchantId_sku: { merchantId: id, sku: "B" } } });
    expect(b.active).toBe(true);
  });

  it("changes nothing when a row has an error", async () => {
    const id = await newMerchant();
    await importCatalog(id, csv("A,Shirt,", "B,Pants,"));
    const r = await importCatalog(id, csv("A,Changed,", "C,New,", ",NoSku,"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatchObject({ row: 4, column: "sku" });
    const products = await prisma.product.findMany({ where: { merchantId: id }, orderBy: { sku: "asc" } });
    expect(products.map((p) => [p.sku, p.title, p.active])).toEqual([
      ["A", "Shirt", true],
      ["B", "Pants", true],
    ]);
  });

  it("keeps a product that an item references when it is dropped", async () => {
    const id = await newMerchant();
    await importCatalog(id, csv("A,Shirt,", "B,Pants,"));
    const product = await prisma.product.findUniqueOrThrow({ where: { merchantId_sku: { merchantId: id, sku: "B" } } });
    const op = await createUser({
      email: `op-${tag}@example.test`, name: "Op", role: "OPERATOR", password: randomBytes(18).toString("base64url"),
    });
    expect(op.ok).toBe(true);
    operatorId = (await prisma.user.findUniqueOrThrow({ where: { email: `op-${tag}@example.test` } })).id;
    const item = await prisma.item.create({ data: { merchantId: id, productId: product.id, operatorId } });

    const r = await importCatalog(id, csv("A,Shirt,"));
    expect(r).toMatchObject({ ok: true, deactivated: 1 });
    const kept = await prisma.item.findUniqueOrThrow({ where: { id: item.id }, include: { product: true } });
    expect(kept.product).toMatchObject({ sku: "B", active: false });
  });

  it("lets two merchants share a sku", async () => {
    const a = await newMerchant();
    const b = await newMerchant();
    expect(await importCatalog(a, csv("SAME,Shirt,"))).toMatchObject({ ok: true, added: 1 });
    expect(await importCatalog(b, csv("SAME,Shirt,"))).toMatchObject({ ok: true, added: 1 });
  });

  it("refuses an unknown merchant", async () => {
    const r = await importCatalog("does-not-exist", csv("A,Shirt,"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0].message).toContain("Merchant");
  });

  it("imports 5,000 rows quickly", async () => {
    const id = await newMerchant();
    const lines = Array.from({ length: 5000 }, (_, i) => `SKU-${i},Product ${i},`);
    let start = performance.now();
    const first = await importCatalog(id, csv(...lines));
    console.log(`5000-row first import: ${Math.round(performance.now() - start)} ms`);
    expect(first).toMatchObject({ ok: true, added: 5000 });

    lines[0] = "SKU-0,Renamed,";
    for (let i = 1; i < 2500; i++) lines[i] = `SKU-${i},Product ${i} v2,`;
    start = performance.now();
    const second = await importCatalog(id, csv(...lines));
    console.log(`5000-row import with 2500 updates: ${Math.round(performance.now() - start)} ms`);
    expect(second).toMatchObject({ ok: true, added: 0, updated: 2500 });
  }, 60_000);
});
