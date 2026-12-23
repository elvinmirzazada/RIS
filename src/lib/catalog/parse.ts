import { CsvError, parse } from "csv-parse/sync";

export type CatalogRow = {
  sku: string;
  ean: string | null;
  title: string;
  size: string | null;
  colour: string | null;
  brand: string | null;
  material: string | null;
  photoLinks: string[];
  expectedParts: string[];
};

export type CatalogError = { row: number; column?: string; message: string };

export type ParseResult = { rows: CatalogRow[]; errors: CatalogError[] };

export const MAX_ROWS = 50_000;
const MAX_ERRORS = 100;
const REQUIRED = ["sku", "title"] as const;
const COLUMNS = [
  "sku", "ean", "title", "size", "colour", "brand", "material", "photo_links", "expected_parts",
];

function detectDelimiter(text: string): string {
  const header = text.split(/\r?\n/, 1)[0] ?? "";
  const semicolons = header.split(";").length;
  const commas = header.split(",").length;
  return semicolons > commas ? ";" : ",";
}

function splitList(value: string): string[] {
  return value.split("|").map((part) => part.trim()).filter(Boolean);
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function capErrors(errors: CatalogError[]): CatalogError[] {
  if (errors.length <= MAX_ERRORS) return errors;
  const more = errors.length - MAX_ERRORS;
  return [
    ...errors.slice(0, MAX_ERRORS),
    { row: 0, message: `${more} more error${more === 1 ? "" : "s"} not shown` },
  ];
}

export function parseCatalogCsv(input: string): ParseResult {
  const text = input.replace(/^\uFEFF/, "");
  if (text.trim() === "") {
    return { rows: [], errors: [{ row: 1, message: "The file is empty" }] };
  }

  let records: string[][];
  try {
    records = parse(text, {
      delimiter: detectDelimiter(text),
      relax_column_count: true,
      skip_empty_lines: false,
    });
  } catch (error) {
    const message = error instanceof CsvError ? error.message : "The file is not valid CSV";
    const row = error instanceof CsvError && typeof error.lines === "number" ? error.lines : 1;
    return { rows: [], errors: [{ row, message: `Invalid CSV: ${message}` }] };
  }

  const headerRecord = records[0] ?? [];
  const index = new Map<string, number>();
  headerRecord.forEach((name, i) => {
    let key = name.trim().toLowerCase();
    if (key === "color") key = "colour";
    if (COLUMNS.includes(key) && !index.has(key)) index.set(key, i);
  });
  const missing = REQUIRED.filter((name) => !index.has(name));
  if (missing.length > 0) {
    return {
      rows: [],
      errors: [{ row: 1, message: `Missing required column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}` }],
    };
  }

  const dataRecords: { row: number; record: string[] }[] = [];
  records.slice(1).forEach((record, i) => {
    if (record.every((cell) => cell.trim() === "")) return;
    dataRecords.push({ row: i + 2, record });
  });

  if (dataRecords.length === 0) {
    return { rows: [], errors: [{ row: 1, message: "The file has a header but no data rows" }] };
  }
  if (dataRecords.length > MAX_ROWS) {
    return {
      rows: [],
      errors: [{ row: 1, message: `The file has ${dataRecords.length} data rows; the limit is ${MAX_ROWS}` }],
    };
  }

  const rows: CatalogRow[] = [];
  const errors: CatalogError[] = [];
  const seenSkus = new Map<string, number>();

  for (const { row, record } of dataRecords) {
    const cell = (name: string) => {
      const i = index.get(name);
      return i === undefined ? "" : (record[i] ?? "").trim();
    };
    const before = errors.length;
    const fail = (column: string, message: string) => errors.push({ row, column, message });

    const sku = cell("sku");
    const title = cell("title");
    const ean = cell("ean");
    const photoLinks = splitList(cell("photo_links"));
    const expectedParts = splitList(cell("expected_parts"));

    if (!sku) fail("sku", "sku is required");
    else if (sku.length > 100) fail("sku", "sku must be at most 100 characters");
    else if (seenSkus.has(sku)) {
      fail("sku", `Duplicate sku "${sku}" (first seen on row ${seenSkus.get(sku)})`);
    } else seenSkus.set(sku, row);

    if (!title) fail("title", "title is required");
    else if (title.length > 255) fail("title", "title must be at most 255 characters");

    if (ean && !/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(ean)) {
      fail("ean", "ean must be 8, 12, 13 or 14 digits");
    }

    for (const link of photoLinks) {
      if (!isHttpUrl(link)) fail("photo_links", `Not a valid http or https URL: ${link}`);
    }

    if (errors.length === before) {
      rows.push({
        sku,
        ean: ean || null,
        title,
        size: cell("size") || null,
        colour: cell("colour") || null,
        brand: cell("brand") || null,
        material: cell("material") || null,
        photoLinks,
        expectedParts,
      });
    }
  }

  return { rows: errors.length > 0 ? [] : rows, errors: capErrors(errors) };
}
