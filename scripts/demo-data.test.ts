import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseCatalogCsv } from "@/lib/catalog/parse";
import { eanCheckDigit, isValidEan13, makeEan13 } from "./demo/ean";
import {
  DEMO_COMPANY_NAMES,
  DEMO_MERCHANTS,
  DEMO_USERS,
  type MerchantKey,
  type ProductLite,
  buildItemPlan,
  isDemoEmail,
} from "./demo/plan";

// The pattern `pnpm test:clean` deletes by (src/lib/test-helpers.ts, which cannot be imported without a database).
const TEST_TAG_PATTERN = /ztest[0-9a-f]{8}/;
const dir = path.resolve(__dirname, "../samples/demo");

function loadCatalogs() {
  const catalogs = {} as Record<MerchantKey, ProductLite[]>;
  for (const m of DEMO_MERCHANTS) {
    const { rows, errors } = parseCatalogCsv(readFileSync(path.join(dir, m.csv), "utf8"));
    expect(errors).toEqual([]);
    catalogs[m.key] = rows
      .filter((r) => !m.inactiveSkus.includes(r.sku))
      .map((r) => ({ sku: r.sku, title: r.title, size: r.size, colour: r.colour, expectedParts: r.expectedParts }));
  }
  return catalogs;
}

describe("EAN-13", () => {
  it("computes known check digits", () => {
    expect(eanCheckDigit("400638133393")).toBe(1);
    expect(makeEan13("590123412345")).toBe("5901234123457");
    expect(isValidEan13("5901234123457")).toBe(true);
    expect(isValidEan13("5901234123458")).toBe(false);
    expect(isValidEan13("590123412345")).toBe(false);
  });
});

describe("demo catalogs", () => {
  it("have valid, unique EANs and SKUs, http photo links and 15 to 20 products each", () => {
    const allEans = new Set<string>();
    for (const m of DEMO_MERCHANTS) {
      const { rows } = parseCatalogCsv(readFileSync(path.join(dir, m.csv), "utf8"));
      expect(rows.length).toBeGreaterThanOrEqual(15);
      expect(rows.length).toBeLessThanOrEqual(20);
      expect(new Set(rows.map((r) => r.sku)).size).toBe(rows.length);
      for (const r of rows) {
        expect(r.ean && isValidEan13(r.ean)).toBe(true);
        expect(r.ean!.startsWith("5400123")).toBe(false);
        allEans.add(r.ean!);
        expect(r.photoLinks[0]).toMatch(/^https?:\/\//);
      }
      for (const sku of m.inactiveSkus) expect(rows.some((r) => r.sku === sku)).toBe(true);
    }
    expect(allEans.size).toBe(54);
    expect(readdirSync(dir).filter((f) => f.endsWith(".csv")).length).toBe(DEMO_MERCHANTS.length);
  });
});

describe("demo names", () => {
  it("never look like test rows and are recognised as demo", () => {
    for (const u of DEMO_USERS) {
      expect(isDemoEmail(u.email)).toBe(true);
      expect(TEST_TAG_PATTERN.test(u.email)).toBe(false);
    }
    for (const name of DEMO_COMPANY_NAMES) expect(TEST_TAG_PATTERN.test(name)).toBe(false);
    expect(isDemoEmail("owner@example.com")).toBe(false);
    expect(isDemoEmail("x@notdemo.test")).toBe(false);
  });
});

describe("item plan", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  const monthStart = new Date("2026-11-30T22:00:00Z");
  const plan = buildItemPlan({ now, monthStart, catalogs: loadCatalogs() });

  it("is deterministic", () => {
    expect(buildItemPlan({ now, monthStart, catalogs: loadCatalogs() }).map((p) => p.grade)).toEqual(plan.map((p) => p.grade));
  });

  it("has about 66 items, most in Tallinn, every grade, mostly A and B", () => {
    expect(plan).toHaveLength(66);
    expect(plan.filter((p) => p.merchant === "tallinn")).toHaveLength(52);
    const count = (g: string) => plan.filter((p) => p.grade === g).length;
    for (const g of ["A", "B", "C", "D", "X"]) expect(count(g)).toBeGreaterThan(0);
    expect(count("A") + count("B")).toBeGreaterThan(plan.length / 2);
    expect(count("D") + count("X")).toBeLessThan(plan.length / 5);
    expect(plan.filter((p) => !p.product)).toHaveLength(5);
    expect(plan.filter((p) => !p.product).every((p) => p.note)).toBe(true);
  });

  it("varies the reasons, order numbers and notes", () => {
    const reasons = new Set(plan.flatMap((p) => p.reasons));
    for (const r of ["Hang tags removed", "Minor flaw", "Needs cleaning or repair", "Care label missing", "Not sellable", "Size label does not match", "Colour does not match"]) {
      expect(reasons.has(r)).toBe(true);
    }
    expect([...reasons].some((r) => /missing$/.test(r) && !/label/i.test(r))).toBe(true);
    const withOrder = plan.filter((p) => p.orderNumber).length;
    expect(withOrder).toBeGreaterThan(plan.length / 4);
    expect(withOrder).toBeLessThan(plan.length * 0.75);
    expect(plan.filter((p) => p.note).length).toBeGreaterThan(5);
  });

  it("dates fall in the last six weeks, saved after scanned and never in the future, on both sides of the month", () => {
    for (const p of plan) {
      expect(p.scannedAt.getTime()).toBeLessThanOrEqual(p.savedAt.getTime());
      expect(p.savedAt.getTime()).toBeLessThan(now.getTime());
      expect(p.scannedAt.getTime()).toBeGreaterThan(now.getTime() - 43 * 86_400_000);
    }
    expect(plan.filter((p) => p.scannedAt < monthStart).length).toBeGreaterThan(3);
    expect(plan.filter((p) => p.scannedAt >= monthStart).length).toBeGreaterThan(3);
    for (const key of ["tallinn", "riga", "urban"]) {
      expect(plan.filter((p) => p.merchant === key && p.savedAt >= monthStart).length).toBeGreaterThan(0);
    }
  });

  it("is made by operators of the right kind, and each shot list matches the rules", () => {
    expect(plan.some((p) => p.userKey === "ops")).toBe(true);
    expect(plan.some((p) => p.userKey === "manager")).toBe(true);
    for (const p of plan) {
      expect(p.shots).toEqual(expect.arrayContaining(["front", "back"]));
      if (p.flaws.length > 0) expect(p.shots).toContain("flaw");
      if (p.product) expect(p.shots).toContain("tag_label");
    }
  });
});
