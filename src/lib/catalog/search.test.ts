import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createTestMerchant, cleanupTag, newTestTag } from "@/lib/test-helpers";
import { importCatalog } from "./import";
import { searchProducts } from "./search";

const tag = newTestTag();
let a: string;
let b: string;

beforeAll(async () => {
  a = (await createTestMerchant({ name: `Search A ${tag}`, gradeActions: {} })).id;
  b = (await createTestMerchant({ name: `Search B ${tag}`, gradeActions: {} })).id;
  const rows = ["sku,title,ean", "ABC-1,Red Cotton Shirt,5400123000010", "ABC-2,Blue Shirt,5400123000027", "XYZ-9,Wool Coat,"];
  for (let i = 0; i < 5; i++) rows.push(`PG-${i},Page item ${i},`);
  await importCatalog(a, rows.join("\n") + "\n");
  await importCatalog(b, "sku,title,ean\nABC-1,Other merchant shirt,5400123000010\n");
  await importCatalog(a, rows.filter((r) => !r.startsWith("XYZ")).join("\n") + "\n");
});

afterAll(async () => {
  await cleanupTag(tag);
  await prisma.$disconnect();
});

describe("searchProducts", () => {
  it("lists everything ordered by title then sku when the query is empty", async () => {
    const r = await searchProducts({ merchantId: a, query: "" });
    expect(r.total).toBe(8);
    const titles = r.products.map((p) => p.title);
    expect(titles).toEqual([...titles].sort());
  });

  it("matches an EAN exactly and stays inside the merchant", async () => {
    const r = await searchProducts({ merchantId: a, query: "5400123000010" });
    expect(r.products.map((p) => p.sku)).toEqual(["ABC-1"]);
    expect(r.products[0].merchantId).toBe(a);
  });

  it("matches sku by prefix only", async () => {
    expect((await searchProducts({ merchantId: a, query: "abc" })).total).toBe(2);
    expect((await searchProducts({ merchantId: a, query: "BC-1" })).total).toBe(0);
  });

  it("matches title by contains, case-insensitively", async () => {
    const r = await searchProducts({ merchantId: a, query: "cotton" });
    expect(r.products.map((p) => p.sku)).toEqual(["ABC-1"]);
  });

  it("treats % and _ as plain characters", async () => {
    for (const q of ["%", "_", "\\", "A_C", "%ABC"]) {
      expect((await searchProducts({ merchantId: a, query: q })).total).toBe(0);
    }
  });

  it("scopes to the merchant", async () => {
    const r = await searchProducts({ merchantId: b, query: "shirt" });
    expect(r.products.map((p) => p.title)).toEqual(["Other merchant shirt"]);
  });

  it("can exclude inactive products", async () => {
    expect((await searchProducts({ merchantId: a, query: "XYZ" })).total).toBe(1);
    expect((await searchProducts({ merchantId: a, query: "XYZ", includeInactive: false })).total).toBe(0);
  });

  it("pages with correct totals", async () => {
    const p1 = await searchProducts({ merchantId: a, query: "", page: 1, pageSize: 3 });
    const p3 = await searchProducts({ merchantId: a, query: "", page: 3, pageSize: 3 });
    expect(p1.total).toBe(8);
    expect(p1.products).toHaveLength(3);
    expect(p3.products).toHaveLength(2);
    expect(p3).toMatchObject({ page: 3, pageSize: 3 });
  });
});
