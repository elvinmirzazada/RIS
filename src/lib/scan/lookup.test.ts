import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/client";
import { type Actor } from "@/lib/access";
import { prisma } from "@/lib/db";
import { createTestMerchant, cleanupTag, newTestTag } from "@/lib/test-helpers";
import { lookupCode } from "./lookup";

const admin: Actor = { id: "admin", role: Role.ADMIN, merchantId: null, companyId: null };
const tag = newTestTag();
let a: string;
let b: string;

const product = (merchantId: string, sku: string, title: string, extra: { ean?: string; active?: boolean } = {}) =>
  prisma.product.create({ data: { merchantId, sku, title, photoLinks: [], expectedParts: [], ...extra } });

beforeAll(async () => {
  a = (await createTestMerchant({ name: `Lookup A ${tag}`, gradeActions: {} })).id;
  b = (await createTestMerchant({ name: `Lookup B ${tag}`, gradeActions: {} })).id;
  await product(a, `SKU-${tag}-1`, `Wool jumper ${tag}`, { ean: "4006381333931" });
  await product(a, `SKU-${tag}-2`, `Cotton shirt ${tag}`, { ean: "0123456789012" });
  await product(a, `SKU-${tag}-OLD`, `Old coat ${tag}`, { ean: "5901234123457", active: false });
  await product(a, `DUP-${tag}-1`, `Dup one ${tag}`, { ean: "7350053850019" });
  await product(a, `DUP-${tag}-2`, `Dup two ${tag}`, { ean: "7350053850019" });
  await product(b, `ONLYB-${tag}`, `Other thing ${tag}`, { ean: "9780201379624" });
});

afterAll(async () => {
  await cleanupTag(tag);
  await prisma.$disconnect();
});

describe("lookupCode", () => {
  it("matches an exact EAN", async () => {
    const r = await lookupCode({ actor: admin, merchantId: a, code: "4006381333931" });
    expect(r.kind).toBe("match");
    if (r.kind === "match") expect(r.product.sku).toBe(`SKU-${tag}-1`);
  });

  it("matches a SKU in a different letter case", async () => {
    const r = await lookupCode({ actor: admin, merchantId: a, code: `sku-${tag}-2`.toLowerCase() });
    expect(r.kind).toBe("match");
    if (r.kind === "match") expect(r.product.title).toBe(`Cotton shirt ${tag}`);
  });

  it("matches a UPC-A code against a stored EAN-13 with a leading zero, and the reverse", async () => {
    const r1 = await lookupCode({ actor: admin, merchantId: a, code: "123456789012" });
    expect(r1.kind).toBe("match");
    if (r1.kind === "match") expect(r1.product.sku).toBe(`SKU-${tag}-2`);
    const r2 = await lookupCode({ actor: admin, merchantId: a, code: "0123456789012" });
    expect(r2.kind).toBe("match");
  });

  it("trims whitespace and line breaks", async () => {
    const r = await lookupCode({ actor: admin, merchantId: a, code: "  4006381333931\r\n" });
    expect(r.kind).toBe("match");
  });

  it("returns candidates for title text", async () => {
    const r = await lookupCode({ actor: admin, merchantId: a, code: `jumper ${tag}` });
    expect(r.kind).toBe("candidates");
    if (r.kind === "candidates") {
      expect(r.total).toBe(1);
      expect(r.products[0].sku).toBe(`SKU-${tag}-1`);
    }
  });

  it("still matches an inactive product", async () => {
    const r = await lookupCode({ actor: admin, merchantId: a, code: "5901234123457" });
    expect(r.kind).toBe("match");
    if (r.kind === "match") expect(r.product.active).toBe(false);
  });

  it("returns none for an unknown code and for an empty one", async () => {
    expect(await lookupCode({ actor: admin, merchantId: a, code: `nothing-${tag}` })).toEqual({ kind: "none", otherMerchants: [] });
    expect(await lookupCode({ actor: admin, merchantId: a, code: "   " })).toEqual({ kind: "none", otherMerchants: [] });
  });

  it("reports a code that exists only in another merchant, without matching it", async () => {
    const byEan = await lookupCode({ actor: admin, merchantId: a, code: "9780201379624" });
    expect(byEan).toEqual({ kind: "none", otherMerchants: [{ id: b, name: `Lookup B ${tag}` }] });
    const bySku = await lookupCode({ actor: admin, merchantId: a, code: `ONLYB-${tag}` });
    expect(bySku).toEqual({ kind: "none", otherMerchants: [{ id: b, name: `Lookup B ${tag}` }] });
  });

  it("returns candidates for a duplicate EAN within a merchant", async () => {
    const r = await lookupCode({ actor: admin, merchantId: a, code: "7350053850019" });
    expect(r.kind).toBe("candidates");
    if (r.kind === "candidates") expect(r.products.map((p) => p.sku)).toEqual([`DUP-${tag}-1`, `DUP-${tag}-2`]);
  });
});
