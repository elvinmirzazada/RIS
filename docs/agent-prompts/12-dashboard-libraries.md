# Package 12: CSV, time, merchant items and usage libraries

Model: Sonnet. Runs first in step 4, alone. No UI.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-step-4-merchant-dashboard.md`, `prisma/schema.prisma`, `src/lib/items.ts`, `src/lib/grading.ts`, `src/lib/checklist.ts`, `src/lib/photos/shots.ts`, `src/lib/catalog/search.ts` (for the `escapeLike` approach) and `src/lib/items.test.ts` (for the database test style).

The plan's "Library contracts" section is binding: packages 13a and 13b are written against those names and shapes. Export exactly those. You may add fields or helpers, not rename or reshape. No schema change; if you believe one is needed, stop and say so in your report.

## Files you own

`src/lib/csv.ts`, `src/lib/time.ts`, `src/lib/merchant-items.ts`, `src/lib/usage.ts`, their tests, and one commented line in `.env.example` for `APP_TIME_ZONE`.

## Tasks

### `src/lib/csv.ts` (pure)

`toCsv(rows)`: UTF-8 byte order mark first, CRLF line ends, comma separator; a cell is quoted when it contains a comma, a quote, a line break, or leading or trailing space, with quotes doubled; `null` and `undefined` become empty; numbers are written plainly. Formula guard: a string cell whose first character is `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading apostrophe. Numbers passed as numbers are not guarded.

### `src/lib/time.ts` (pure)

- `APP_TIME_ZONE`: `process.env.APP_TIME_ZONE` when it is a valid IANA zone, otherwise `Europe/Tallinn`.
- `formatDateTime`, `formatDate`: with `Intl.DateTimeFormat`, English, day month year and 24-hour time, in `APP_TIME_ZONE`.
- `dayRange(from, to)`: each a `YYYY-MM-DD` day in `APP_TIME_ZONE`; returns UTC instants with `gte` at the start of `from` and `lt` at the start of the day after `to`. Invalid or missing input leaves that bound out. Must be right across daylight-saving changes (a day can be 23 or 25 hours); do not add 24 hours to get the next day. No date library is installed; do it with `Intl` and test it.
- `monthRange("YYYY-MM")` and `currentMonth()` in the same zone; an invalid month throws a clear error.

### `src/lib/merchant-items.ts`

- `parseItemFilters`: reads `grade` (repeated or comma-separated, values A, B, C, D, X, duplicates removed), `from`, `to` (valid `YYYY-MM-DD` only; when both are given and `from` is after `to`, swap them), and `q` (trimmed, at most 100 characters). Anything invalid is dropped silently.
- `filtersToQuery(filters, extra)`: the query string (without `?`) for links, stable order, empty when there is nothing; `extra` adds keys such as `page` or `merchant`.
- Shared where-clause builder: always `merchantId` and `status: SAVED`; grades; `savedAt` within `dayRange`; `q` matches product SKU by prefix, product title by contains, or order number by prefix, with `%`, `_` and `\` escaped as in `src/lib/catalog/search.ts`.
- `listMerchantItems`: newest first by `savedAt` then id; page clamped to at least 1; page size default 50, clamped 1 to 200; `thumbnailPhotoId` is the `front` photo, else the first photo in `SHOT_TYPES` order, else null; `gradeCounts` counts per grade for the same filters except the grade filter itself (so the counts show what each grade would give), with zero for absent grades. Avoid one query per row.
- `getMerchantItem`: null unless the item exists, belongs to `merchantId` and is `SAVED`. Answers come out in checklist order with the question label and the option label from `buildChecklist` (for an item with a product; fall back to the raw name and value when a label is not found, for example when the catalog product changed since); the `flaws` answer is turned into `flaws` labels and left out of `answers`. `reasons` from `gradeItem`. Photos in `SHOT_TYPES` order with labels.
- `exportMerchantItems`: same filters, no paging, newest first, at most 50,000 rows (`truncated` true when more matched). Header row, then one row per item: saved at (ISO 8601 with offset in `APP_TIME_ZONE`), item id, grade, action, reasons (joined with `; `), SKU, EAN, title, size, colour, brand, order number, note, flaws (joined with `; `), operator name, then one column per shot type with `${baseUrl}/photos/<id>` or empty. Built with `toCsv`. Fetch in batches so 50,000 rows do not load in one query with all relations.

### `src/lib/usage.ts`

- `getUsage(month)`: every merchant, ordered by name, including those with no items; counts `SAVED` items with `savedAt` in `monthRange(month)`; `byGrade` with zeros; `unidentified` counts those with no product; `totals` over all rows. Use grouped queries, not one query per merchant.
- `usageToCsv`: header, one row per merchant (name, tier, total, A, B, C, D, X, unidentified), then a total row; month in the first column of every row.

### Tests

- `csv.test.ts`: quoting cases, line breaks in cells, nulls, numbers, each formula-guard character, negative number passed as a number is untouched and passed as a string is guarded, BOM and CRLF.
- `time.test.ts` with `APP_TIME_ZONE` unset (Tallinn): an ordinary day; the days of the spring and autumn clock changes (2027-03-28 and 2027-10-31) give 23 and 25 hour ranges; year end; month ranges including December; invalid input; formatting of a known instant.
- `merchant-items.test.ts` (Docker database, own merchants, users, products and items with a unique prefix, deleted afterwards; create saved items by inserting rows directly with chosen `savedAt` values, since `finalizeItem` uses the current time): parse and query round trip; scoping to the merchant; in-progress items excluded everywhere; each filter alone and combined; an item saved at 21:30 UTC in winter falls on the next Tallinn day; search by SKU prefix, title word, order number, and a query with `%`; paging and totals; grade counts ignore the grade filter but respect the others; thumbnail choice; detail returns labels, flaws, reasons and photos in order, and null for another merchant's item and for an in-progress item; export has the header plus one row per match, the photo links, a guarded note starting with `=`, and respects the filters.
- `usage.test.ts`: counts per merchant, grade and unidentified for a month; items outside the month and in-progress items excluded; a merchant with no items has zeros; totals; CSV shape. Other data may exist in the database, so assert on your own merchants' rows, not on the whole result.
- Never touch the Demo Merchant or the existing admin and operator users.

## Done when

`pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test` pass. Your report lists the exact exported names and types (including the full `MerchantItemDetail` shape and the CSV column headers), and any deviation from the plan's contracts with the reason.
