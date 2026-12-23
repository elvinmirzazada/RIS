# Package 3a: catalog library (parse, import, search)

Model: Sonnet. Runs after package 2, in parallel with package 3b. Covers the library half of plan sections 5 and 6, and the tests of section 7. No UI.

Read `docs/agent-prompts/00-conventions.md`, the plan, `prisma/schema.prisma` and `src/lib/db.ts`.

## Files you own

Everything under `src/lib/catalog/` and `samples/`. Do not touch `src/app/`; package 3b is editing it at the same time. Do not change the Prisma schema; if you believe it must change, stop and say so in your report.

## Tasks

### `src/lib/catalog/parse.ts`

`parseCatalogCsv(text: string): ParseResult`, a pure function with no database or file access.

- Input format: header row required, columns `sku, ean, title, size, colour, brand, material, photo_links, expected_parts`. Header names are matched case-insensitively and trimmed; accept `color` as an alias of `colour`. Column order is free. Unknown extra columns are ignored. Strip a UTF-8 byte order mark. Accept comma or semicolon as the delimiter (detect from the header line), because Excel in European locales exports semicolons.
- Rules per row: `sku` and `title` required after trimming; `sku` at most 100 characters, `title` at most 255; `ean` optional, digits only, length 8, 12, 13 or 14 (keep it as a string so leading zeros survive); `photo_links` and `expected_parts` split on `|`, trimmed, empty parts dropped; every photo link must be an `http` or `https` URL; duplicate `sku` within the file is an error on the second occurrence. Fully empty lines are skipped.
- Output: `{ rows: CatalogRow[], errors: { row: number, column?: string, message: string }[] }`, where `row` is the line number in the file as a spreadsheet shows it (header is row 1). Missing required header columns give one error with row 1 and no row parsing. A file with a header and no data rows is an error. Cap the reported errors at 100 and add a final entry saying how many more there are.
- Limit: 50,000 data rows; more is one error.

### `src/lib/catalog/import.ts`

`importCatalog(merchantId: string, text: string): Promise<ImportResult>`

- Runs `parseCatalogCsv`. Any error: return `{ ok: false, errors }` and write nothing.
- Otherwise, in one transaction with a generous timeout: load the merchant's existing products (sku and id), insert new rows in batches with `createMany`, update existing rows, set `active = true` on every row in the file, and set `active = false` on products of this merchant whose sku is not in the file. Never delete a product. Return `{ ok: true, added, updated, deactivated, total }`.
- Updating thousands of rows one by one inside a transaction is slow; batch the work sensibly (for example chunked `Promise.all`, or skip rows whose values did not change). A 5,000-row file should import in a few seconds locally.
- Unknown merchantId returns `{ ok: false, errors }` with a clear message.

### `src/lib/catalog/search.ts`

`searchProducts({ merchantId, query, page, pageSize = 50, includeInactive = true }): Promise<{ products, total, page, pageSize }>`

- Empty query lists everything, ordered by title then sku.
- A query that is all digits and 8 to 14 long matches `ean` exactly first; otherwise match `sku` by prefix and `title` by contains, case-insensitive. Scoped to the merchant always. This function is reused by the scan screen in step 2, so keep it free of UI concerns.

### `samples/catalog-example.csv`

About 12 realistic clothing rows across 3 styles with size and colour variants, valid EAN-13 codes with correct check digits, photo links on a neutral placeholder image host, two or three expected parts where it makes sense (for example `belt|dust bag`). This file is sent to pilot merchants as the template.

### Tests

- `parse.test.ts`: valid file; missing required header; missing sku; missing title; bad EAN (letters, wrong length); EAN leading zero preserved; duplicate sku; `|` lists; bad photo URL; empty file; header only; quoted field containing a comma and a line break; semicolon delimiter; byte order mark; `color` alias; row numbers in errors are correct; the sample file parses with zero errors.
- `import.test.ts`, against the Docker database, each test using its own freshly created merchant and deleting it afterwards: first import inserts all; second import with one changed row and one removed row gives the right added, updated and deactivated counts and the removed product still exists with `active = false`; a re-added sku becomes active again; a file with one bad row changes nothing; a product referenced by an `Item` survives being dropped from the catalog; two merchants may share the same sku.
- `search.test.ts`: EAN exact match, sku prefix, title contains, merchant scoping, paging totals.

## Done when

`pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test` pass (database running via `pnpm db:up`). Your report lists the exported function signatures and types exactly, plus the measured time of a 5,000-row import.
