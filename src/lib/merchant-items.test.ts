import { randomBytes } from "node:crypto";
import "dotenv/config";
import { parse } from "csv-parse/sync";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Grade, ItemStatus, Role } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { createTestMerchant, cleanupTag, newTestTag } from "@/lib/test-helpers";
import { createUser } from "@/lib/users";
import {
  EXPORT_HEADERS,
  exportMerchantItems,
  filtersToQuery,
  getMerchantItem,
  listMerchantItems,
  parseItemFilters,
  type ItemFilters,
} from "./merchant-items";

const tag = newTestTag();
let m1: string;
let m2: string;
let operatorId: string;
const ids: Record<string, string> = {};

const none: ItemFilters = { grades: [] };
const list = (filters: ItemFilters, extra: { page?: number; pageSize?: number } = {}) =>
  listMerchantItems({ merchantId: m1, filters, ...extra });
const idsOf = async (filters: ItemFilters) => (await list(filters)).items.map((i) => i.id);

async function product(merchantId: string, key: string, title: string) {
  return (
    await prisma.product.create({
      data: {
        merchantId,
        sku: `MI-${tag}-${key}`,
        ean: `99${tag}${key}`,
        title,
        size: "M",
        colour: "Red",
        brand: "Acme",
        photoLinks: ["https://example.test/a.jpg"],
        expectedParts: ["belt"],
      },
    })
  ).id;
}

async function item(
  key: string,
  data: {
    merchantId?: string;
    productId?: string | null;
    grade?: Grade | null;
    status?: ItemStatus;
    savedAt?: string | null;
    orderNumber?: string | null;
    note?: string | null;
    photos?: string[];
    answers?: [string, string][];
  },
) {
  const created = await prisma.item.create({
    data: {
      merchantId: data.merchantId ?? m1,
      productId: data.productId ?? null,
      operatorId,
      grade: data.grade ?? null,
      status: data.status ?? ItemStatus.SAVED,
      gradeAction: data.grade ? `Action ${data.grade}` : null,
      savedAt: data.savedAt ? new Date(data.savedAt) : null,
      orderNumber: data.orderNumber ?? null,
      note: data.note ?? null,
      photos: { create: (data.photos ?? []).map((s) => ({ shotType: s, filePath: `${tag}/${key}-${s}.jpg` })) },
      answers: { create: (data.answers ?? []).map(([checkName, result]) => ({ checkName, result })) },
    },
  });
  ids[key] = created.id;
}

beforeAll(async () => {
  m1 = (await createTestMerchant({ name: `MI1 ${tag}`, gradeActions: {} })).id;
  m2 = (await createTestMerchant({ name: `MI2 ${tag}`, gradeActions: {} })).id;
  const u = await createUser({
    email: `mi-op-${tag}@example.test`,
    name: `Operator ${tag}`,
    role: Role.OPERATOR,
    password: randomBytes(18).toString("base64url"),
  });
  if (!u.ok) throw new Error(u.error);
  operatorId = u.userId;

  const p1 = await product(m1, "P1", `Jacket ${tag} one`);
  const p2 = await product(m1, "P2", `Coat ${tag} two`);
  const px = await product(m2, "PX", `Jacket ${tag} other`);

  await item("i1", { productId: p1, grade: Grade.A, savedAt: "2027-01-15T10:00:00Z", orderNumber: "ORD-100", photos: ["back", "front"] });
  await item("i2", { productId: p2, grade: Grade.B, savedAt: "2027-01-15T22:30:00Z", orderNumber: "ORD-200", photos: ["back", "tag_label"] });
  await item("i3", {
    productId: p1,
    grade: Grade.C,
    savedAt: "2027-01-16T22:30:00Z",
    orderNumber: "%50_X",
    note: "=cmd|calc",
    photos: ["flaw", "front", "tag_label"],
    answers: [
      ["condition", "minor_flaw"],
      ["legacy_check", "odd"],
      ["style_match", "yes"],
      ["flaws", "stain,odour"],
      ["colour_match", "yes"],
    ],
  });
  await item("i4", { grade: Grade.X, savedAt: "2027-01-20T10:00:00Z", note: "Plain, with comma" });
  await item("i5", { productId: p1, status: ItemStatus.IN_PROGRESS, photos: ["front"] });
  await item("i6", { productId: p1, grade: Grade.B, status: ItemStatus.IN_PROGRESS, savedAt: "2027-01-15T12:00:00Z" });
  await item("o1", { merchantId: m2, productId: px, grade: Grade.A, savedAt: "2027-01-15T10:00:00Z", orderNumber: "ORD-100" });
});

afterAll(async () => {
  await cleanupTag(tag);
  await prisma.$disconnect();
});

describe("filters", () => {
  it("parses repeated and comma-separated grades, dedupes, and drops invalid values", () => {
    expect(parseItemFilters({ grade: ["b", "A,B", "Z"], from: "2027-01-01", to: "bad", q: "  hi  " })).toEqual({
      grades: ["A", "B"],
      from: "2027-01-01",
      query: "hi",
    });
    expect(parseItemFilters({ from: "2027-02-30" })).toEqual({ grades: [] });
  });
  it("swaps from and to when reversed and caps the query", () => {
    const f = parseItemFilters({ from: "2027-03-02", to: "2027-03-01", q: "x".repeat(150) });
    expect([f.from, f.to, f.query!.length]).toEqual(["2027-03-01", "2027-03-02", 100]);
  });
  it("round-trips through a query string", () => {
    const f: ItemFilters = { grades: ["A", "C"], from: "2027-01-01", to: "2027-01-31", query: "a&b c" };
    const qs = filtersToQuery(f, { page: "2" });
    expect(qs).toBe("grade=A%2CC&from=2027-01-01&to=2027-01-31&q=a%26b+c&page=2");
    expect(parseItemFilters(Object.fromEntries(new URLSearchParams(qs)))).toEqual(f);
    expect(filtersToQuery(none)).toBe("");
    expect(filtersToQuery(none, { merchant: "x" })).toBe("merchant=x");
  });
});

describe("listMerchantItems", () => {
  it("scopes to the merchant, excludes in-progress, newest first", async () => {
    const r = await list(none);
    expect(r.items.map((i) => i.id)).toEqual([ids.i4, ids.i3, ids.i2, ids.i1]);
    expect(r.total).toBe(4);
    expect(r.gradeCounts).toEqual({ A: 1, B: 1, C: 1, D: 0, X: 1 });
  });
  it("filters by grade, several grades, and dates", async () => {
    expect(await idsOf({ grades: ["B"] })).toEqual([ids.i2]);
    expect(await idsOf({ grades: ["A", "X"] })).toEqual([ids.i4, ids.i1]);
    expect(await idsOf({ grades: [], from: "2027-01-16", to: "2027-01-16" })).toEqual([ids.i2]);
    expect(await idsOf({ grades: [], from: "2027-01-17", to: "2027-01-17" })).toEqual([ids.i3]);
    expect(await idsOf({ grades: [], from: "2027-01-17" })).toEqual([ids.i4, ids.i3]);
    expect(await idsOf({ grades: [], to: "2027-01-15" })).toEqual([ids.i1]);
  });
  it("searches SKU prefix, title word, order number and escapes wildcards", async () => {
    expect(await idsOf({ grades: [], query: `MI-${tag}-P1` })).toEqual([ids.i3, ids.i1]);
    expect(await idsOf({ grades: [], query: `p2` }).then((r) => r.length)).toBe(0);
    expect(await idsOf({ grades: [], query: "Coat" })).toEqual([ids.i2]);
    expect(await idsOf({ grades: [], query: "ORD-2" })).toEqual([ids.i2]);
    expect(await idsOf({ grades: [], query: "%5" })).toEqual([ids.i3]);
    expect(await idsOf({ grades: [], query: "%" })).toEqual([ids.i3]);
    expect(await idsOf({ grades: [], query: "_" })).toEqual([]);
  });
  it("combines filters", async () => {
    expect(await idsOf({ grades: ["A", "C"], from: "2027-01-15", to: "2027-01-15", query: `Jacket ${tag}` })).toEqual([ids.i1]);
  });
  it("pages with totals", async () => {
    const p1 = await list(none, { page: 1, pageSize: 2 });
    const p2 = await list(none, { page: 2, pageSize: 2 });
    const p3 = await list(none, { page: 3, pageSize: 2 });
    expect(p1.items.map((i) => i.id)).toEqual([ids.i4, ids.i3]);
    expect(p2.items.map((i) => i.id)).toEqual([ids.i2, ids.i1]);
    expect(p3.items).toEqual([]);
    expect([p1.total, p3.total, p1.pageSize]).toEqual([4, 4, 2]);
    expect((await list(none, { page: -4, pageSize: 9999 })).page).toBe(1);
    expect((await list(none, { pageSize: 9999 })).pageSize).toBe(200);
  });
  it("grade counts ignore the grade filter but respect the others", async () => {
    const r = await list({ grades: ["A"], from: "2027-01-16", to: "2027-01-16" });
    expect(r.total).toBe(0);
    expect(r.gradeCounts).toEqual({ A: 0, B: 1, C: 0, D: 0, X: 0 });
    const s = await list({ grades: ["A"] });
    expect(s.total).toBe(1);
    expect(s.gradeCounts.X).toBe(1);
  });
  it("chooses the front photo, else the first shot in order, else null", async () => {
    const r = await list(none);
    const by = Object.fromEntries(r.items.map((i) => [i.id, i]));
    const photoId = async (key: string, shot: string) =>
      (await prisma.photo.findUniqueOrThrow({ where: { itemId_shotType: { itemId: ids[key], shotType: shot } } })).id;
    expect(by[ids.i1].thumbnailPhotoId).toBe(await photoId("i1", "front"));
    expect(by[ids.i2].thumbnailPhotoId).toBe(await photoId("i2", "tag_label"));
    expect(by[ids.i3].thumbnailPhotoId).toBe(await photoId("i3", "front"));
    expect(by[ids.i4].thumbnailPhotoId).toBeNull();
    expect([by[ids.i1].photoCount, by[ids.i3].photoCount, by[ids.i4].photoCount]).toEqual([2, 3, 0]);
  });
  it("returns row fields", async () => {
    const row = (await list({ grades: ["C"] })).items[0];
    expect(row).toMatchObject({
      grade: "C",
      gradeAction: "Action C",
      productTitle: `Jacket ${tag} one`,
      sku: `MI-${tag}-P1`,
      size: "M",
      colour: "Red",
      orderNumber: "%50_X",
    });
    expect(row.savedAt.toISOString()).toBe("2027-01-16T22:30:00.000Z");
  });
});

describe("getMerchantItem", () => {
  it("returns labelled answers in checklist order, flaws, reasons and photos in shot order", async () => {
    const d = await getMerchantItem({ merchantId: m1, itemId: ids.i3 });
    expect(d).not.toBeNull();
    expect(d!.answers.map((a) => a.checkName)).toEqual(["style_match", "colour_match", "condition", "legacy_check"]);
    expect(d!.answers[0]).toEqual({
      checkName: "style_match",
      label: "Same style as the catalog photos?",
      result: "yes",
      resultLabel: "Yes",
    });
    expect(d!.answers[1].label).toBe("Colour is Red?");
    expect(d!.answers[2].resultLabel).toBe("Minor flaw");
    expect(d!.answers[3]).toMatchObject({ label: "legacy_check", resultLabel: "odd" });
    expect(d!.flaws).toEqual(["Stain", "Odour"]);
    expect(d!.reasons).toEqual(["Minor flaw"]);
    expect(d!.photos.map((p) => p.shotType)).toEqual(["tag_label", "front", "flaw"]);
    expect(d!.photos[0].label).toBe("Tag and label");
    expect(d).toMatchObject({
      grade: "C",
      gradeAction: "Action C",
      merchantName: `MI1 ${tag}`,
      operatorName: `Operator ${tag}`,
      orderNumber: "%50_X",
      note: "=cmd|calc",
    });
    expect(d!.product).toMatchObject({ sku: `MI-${tag}-P1`, brand: "Acme", photoLinks: ["https://example.test/a.jpg"] });
  });
  it("handles unidentified items", async () => {
    const d = await getMerchantItem({ merchantId: m1, itemId: ids.i4 });
    expect(d!.product).toBeNull();
    expect(d!.note).toBe("Plain, with comma");
    expect(d!.reasons).toEqual(["No catalog match"]);
    expect(d!.flaws).toEqual([]);
  });
  it("returns null for another merchant, in-progress and unknown items", async () => {
    expect(await getMerchantItem({ merchantId: m2, itemId: ids.i1 })).toBeNull();
    expect(await getMerchantItem({ merchantId: m1, itemId: ids.o1 })).toBeNull();
    expect(await getMerchantItem({ merchantId: m1, itemId: ids.i5 })).toBeNull();
    expect(await getMerchantItem({ merchantId: m1, itemId: ids.i6 })).toBeNull();
    expect(await getMerchantItem({ merchantId: m1, itemId: "nope" })).toBeNull();
  });
});

describe("exportMerchantItems", () => {
  const run = async (filters: ItemFilters) => {
    const r = await exportMerchantItems({ merchantId: m1, filters, baseUrl: "https://app.test/" });
    const rows: string[][] = parse(r.csv, { bom: true, relax_column_count: false });
    return { ...r, rows };
  };

  it("has the header and one row per matching item, newest first", async () => {
    const r = await run(none);
    expect(r.rowCount).toBe(4);
    expect(r.truncated).toBe(false);
    expect(r.rows[0]).toEqual(EXPORT_HEADERS);
    expect(r.rows.map((x) => x[1]).slice(1)).toEqual([ids.i4, ids.i3, ids.i2, ids.i1]);
    expect(r.csv.charCodeAt(0)).toBe(0xfeff);
  });
  it("writes dates, photo links, flaws, reasons and guards formulas", async () => {
    const r = await run(none);
    const h = (name: string) => EXPORT_HEADERS.indexOf(name);
    const row3 = r.rows.find((x) => x[1] === ids.i3)!;
    expect(row3[h("Saved at")]).toBe("2027-01-17T00:30:00.000+02:00");
    expect(row3[h("Note")]).toBe("'=cmd|calc");
    expect(row3[h("Flaws")]).toBe("Stain; Odour");
    expect(row3[h("Reasons")]).toBe("Minor flaw");
    expect(row3[h("Action")]).toBe("Action C");
    expect(row3[h("SKU")]).toBe(`MI-${tag}-P1`);
    expect(row3[h("Order number")]).toBe("%50_X");
    expect(row3[h("Operator")]).toBe(`Operator ${tag}`);
    const front = await prisma.photo.findUniqueOrThrow({ where: { itemId_shotType: { itemId: ids.i3, shotType: "front" } } });
    expect(row3[h("Photo: Front")]).toBe(`https://app.test/photos/${front.id}`);
    expect(row3[h("Photo: Back")]).toBe("");
    const row4 = r.rows.find((x) => x[1] === ids.i4)!;
    expect(row4[h("Note")]).toBe("Plain, with comma");
    expect(row4[h("SKU")]).toBe("");
  });
  it("respects the filters", async () => {
    const r = await run({ grades: ["A", "B"], from: "2027-01-15", to: "2027-01-15" });
    expect(r.rows.slice(1).map((x) => x[1])).toEqual([ids.i1]);
    expect((await run({ grades: [], query: "Coat" })).rowCount).toBe(1);
    expect((await run({ grades: ["D"] })).rowCount).toBe(0);
  });
});
