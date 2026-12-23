import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCatalogCsv } from "./parse";

const H = "sku,ean,title,size,colour,brand,material,photo_links,expected_parts";

describe("parseCatalogCsv", () => {
  it("parses a valid file", () => {
    const r = parseCatalogCsv(`${H}\nA1,12345678,Shirt,M,Red,Acme,Cotton,https://x.test/a.jpg,belt\n`);
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      {
        sku: "A1", ean: "12345678", title: "Shirt", size: "M", colour: "Red", brand: "Acme",
        material: "Cotton", photoLinks: ["https://x.test/a.jpg"], expectedParts: ["belt"],
      },
    ]);
  });

  it("reports a missing required header on row 1", () => {
    const r = parseCatalogCsv("sku,size\nA1,M\n");
    expect(r.rows).toEqual([]);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toMatchObject({ row: 1 });
    expect(r.errors[0].message).toContain("title");
  });

  it("reports a missing sku", () => {
    const r = parseCatalogCsv("sku,title\n,Shirt\n");
    expect(r.errors).toEqual([{ row: 2, column: "sku", message: "sku is required" }]);
  });

  it("reports a missing title", () => {
    const r = parseCatalogCsv("sku,title\nA1, \n");
    expect(r.errors).toEqual([{ row: 2, column: "title", message: "title is required" }]);
  });

  it("rejects EANs with letters or the wrong length", () => {
    const r = parseCatalogCsv("sku,title,ean\nA1,T,1234567X\nA2,T,123456789\n");
    expect(r.errors.map((e) => [e.row, e.column])).toEqual([[2, "ean"], [3, "ean"]]);
  });

  it("keeps leading zeros in an EAN", () => {
    const r = parseCatalogCsv("sku,title,ean\nA1,T,0012345678905\n");
    expect(r.rows[0].ean).toBe("0012345678905");
  });

  it("treats an empty EAN as null", () => {
    expect(parseCatalogCsv("sku,title,ean\nA1,T,\n").rows[0].ean).toBeNull();
  });

  it("flags the second occurrence of a duplicate sku", () => {
    const r = parseCatalogCsv("sku,title\nA1,T\nB1,T\nA1,T\n");
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toMatchObject({ row: 4, column: "sku" });
  });

  it("splits | lists, trims and drops empty parts", () => {
    const r = parseCatalogCsv(
      "sku,title,photo_links,expected_parts\nA1,T,https://x.test/1.jpg| https://x.test/2.jpg ||,belt | dust bag|\n",
    );
    expect(r.rows[0].photoLinks).toEqual(["https://x.test/1.jpg", "https://x.test/2.jpg"]);
    expect(r.rows[0].expectedParts).toEqual(["belt", "dust bag"]);
  });

  it("rejects a bad photo URL", () => {
    const r = parseCatalogCsv("sku,title,photo_links\nA1,T,ftp://x.test/a.jpg\nA2,T,not a url\n");
    expect(r.errors.map((e) => [e.row, e.column])).toEqual([[2, "photo_links"], [3, "photo_links"]]);
  });

  it("reports an empty file", () => {
    expect(parseCatalogCsv("").errors).toHaveLength(1);
    expect(parseCatalogCsv("  \n\n").errors).toHaveLength(1);
  });

  it("reports a header with no data rows", () => {
    const r = parseCatalogCsv(`${H}\n\n`);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0].message).toContain("no data rows");
  });

  it("handles a quoted field with a comma and a line break", () => {
    const r = parseCatalogCsv('sku,title,material\nA1,"Shirt, long\nsleeve","Cotton, 100%"\nB1,T,\n,Bad,\n');
    expect(r.rows).toEqual([]);
    expect(r.errors).toEqual([{ row: 4, column: "sku", message: "sku is required" }]);
    const ok = parseCatalogCsv('sku,title,material\nA1,"Shirt, long\nsleeve","Cotton, 100%"\n');
    expect(ok.rows[0].title).toBe("Shirt, long\nsleeve");
    expect(ok.rows[0].material).toBe("Cotton, 100%");
  });

  it("accepts a semicolon delimiter", () => {
    const r = parseCatalogCsv("sku;title;expected_parts\nA1;Shirt, red;belt|bag\n");
    expect(r.errors).toEqual([]);
    expect(r.rows[0].title).toBe("Shirt, red");
    expect(r.rows[0].expectedParts).toEqual(["belt", "bag"]);
  });

  it("strips a byte order mark", () => {
    const r = parseCatalogCsv("\uFEFFsku,title\nA1,T\n");
    expect(r.errors).toEqual([]);
    expect(r.rows[0].sku).toBe("A1");
  });

  it("accepts color as an alias, any header case and any column order", () => {
    const r = parseCatalogCsv(" Title , SKU ,Color,Extra\nShirt,A1,Red,ignored\n");
    expect(r.errors).toEqual([]);
    expect(r.rows[0]).toMatchObject({ sku: "A1", title: "Shirt", colour: "Red" });
  });

  it("skips blank lines but keeps spreadsheet row numbers", () => {
    const r = parseCatalogCsv("sku,title\nA1,T\n\n,Bad\nA3,T\n");
    expect(r.rows).toEqual([]);
    expect(r.errors).toEqual([{ row: 4, column: "sku", message: "sku is required" }]);
  });

  it("caps reported errors at 100 and says how many more", () => {
    const lines = Array.from({ length: 150 }, (_, i) => `,T${i}`).join("\n");
    const r = parseCatalogCsv(`sku,title\n${lines}\n`);
    expect(r.errors).toHaveLength(101);
    expect(r.errors[100].message).toBe("50 more errors not shown");
  });

  it("rejects more than 50,000 data rows with one error", () => {
    const lines = Array.from({ length: 50_001 }, (_, i) => `S${i},T`).join("\n");
    const r = parseCatalogCsv(`sku,title\n${lines}\n`);
    expect(r.errors).toHaveLength(1);
  });

  it("parses the sample catalog without errors", () => {
    const text = readFileSync(new URL("../../../samples/catalog-example.csv", import.meta.url), "utf8");
    const r = parseCatalogCsv(text);
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(12);
  });
});
