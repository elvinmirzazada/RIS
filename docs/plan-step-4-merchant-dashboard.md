# Action plan: MVP step 4, Merchant dashboard (week 6)

## Goal

Roadmap exit test: *after week 6 a merchant can see it*. A merchant user signs in and finds their inspected items with grade, date and photos, filters them, opens one to see the full report, and exports a period as CSV. The admin sees item counts per merchant and tier for invoicing.

## What exists from steps 1 to 3

- Saved items carry `grade`, `gradeAction` (the action text at save time), `savedAt`, answers and photos.
- `gradeItem` gives the reasons for a grade from the answers; `buildChecklist` and `FLAW_TYPES` give the labels for answers.
- `/photos/[photoId]` already serves a photo to a merchant user whose merchant owns the item.
- `/items` is a placeholder page for the merchant role; `requireRole` sends each role to its own area.
- No schema change is needed in this step.

## Decisions

| Topic | Decision | Reason |
|---|---|---|
| What a merchant sees | Only `SAVED` items of their own merchant. The merchant id always comes from the session, never from the URL. | In-progress items are unfinished work; another merchant's data must be unreachable. |
| Admin view | An admin can open the same screens for any merchant through `/items?merchant=<id>`, with a merchant picker. | The founder needs to see what a merchant sees when they call with a question. |
| Filters | Grade (several), date from and to (by save date), and a search box over SKU, title and order number. All in the URL, so a filtered view can be bookmarked and the export uses the same filters. | Roadmap: "filters by grade and date"; the go-live criterion is finding an item within a minute, which needs search. |
| Dates | Shown and filtered in one business time zone, `APP_TIME_ZONE`, default `Europe/Tallinn`. | The server may run in UTC; "items saved on 3 March" must mean the bench's day. |
| List | 50 per page, newest first, with the front photo as thumbnail and the count of items per grade for the current filters. | Quick scan of a day's returns. |
| Export | CSV of all items matching the current filters, up to 50,000 rows; UTF-8 with a byte order mark so Excel opens it correctly; cells that start with `=`, `+`, `-` or `@` are neutralised. | Notes are typed by operators and opened by merchants in a spreadsheet; such a cell could otherwise run as a formula. |
| Photos in the export | One column per shot with a link to the photo; the link works only for a signed-in user with access. | No public photo links. |
| Usage | Per merchant for a chosen month: tier, saved items, split by grade, and how many were unidentified; a total row; CSV download. | Roadmap: "item counts per merchant and tier for invoicing", invoiced by hand. |
| Tier in usage | The merchant's current tier. | The tier is a field on the merchant in the MVP. If a merchant changes tier mid-month, the admin adjusts the invoice by hand. |

## Screens

| Route | Role | What it does |
|---|---|---|
| `/items` | Merchant, admin | Filters, per-grade counts, the item table (thumbnail, saved date, grade, product, SKU, size, colour, order number, action), paging, and "Export CSV". |
| `/items/[id]` | Merchant, admin | The report for one item: grade, action taken, reasons, matched product with its catalog photo, the inspection photos large (each opens full size), checklist answers with their labels, order number, note, operator and time. An unidentified item shows its note in place of the product. |
| `/items/export` | Merchant, admin | Downloads the CSV for the current filters. |
| `/admin/usage` | Admin | Month picker, the usage table and "Download CSV". Linked from the admin bar. |

## Library contracts

Fixed here so the agents can work in parallel.

```ts
// src/lib/csv.ts (pure)
function toCsv(rows: (string | number | null | undefined)[][]): string;   // BOM, CRLF, quoting, formula guard

// src/lib/time.ts (pure)
const APP_TIME_ZONE: string;
function formatDateTime(date: Date): string;       // e.g. 3 Mar 2027, 14:05
function formatDate(date: Date): string;
function dayRange(from?: string, to?: string): { gte?: Date; lt?: Date };   // "YYYY-MM-DD" in APP_TIME_ZONE, `to` inclusive
function monthRange(month: string): { gte: Date; lt: Date };                // "YYYY-MM"
function currentMonth(): string;

// src/lib/merchant-items.ts
type ItemFilters = { grades: Grade[]; from?: string; to?: string; query?: string };
function parseItemFilters(params: Record<string, string | string[] | undefined>): ItemFilters;   // invalid values dropped
function filtersToQuery(filters: ItemFilters, extra?: Record<string, string>): string;            // for links and the export URL
type MerchantItemRow = { id: string; savedAt: Date; grade: Grade; gradeAction: string | null; productTitle: string | null; sku: string | null;
                         size: string | null; colour: string | null; orderNumber: string | null; thumbnailPhotoId: string | null; photoCount: number };
function listMerchantItems(input: { merchantId: string; filters: ItemFilters; page?: number; pageSize?: number }):
  Promise<{ items: MerchantItemRow[]; total: number; page: number; pageSize: number; gradeCounts: Record<Grade, number> }>;
function getMerchantItem(input: { merchantId: string; itemId: string }): Promise<MerchantItemDetail | null>;   // null unless SAVED and of that merchant
//   MerchantItemDetail = { item fields, product | null, merchantName, operatorName, answers: { checkName, label, result, resultLabel }[],
//                          flaws: string[] (labels), reasons: string[], photos: { id, shotType, label }[] }
function exportMerchantItems(input: { merchantId: string; filters: ItemFilters; baseUrl: string }): Promise<{ csv: string; rowCount: number; truncated: boolean }>;

// src/lib/usage.ts
type UsageRow = { merchantId: string; merchantName: string; tier: Tier; total: number; byGrade: Record<Grade, number>; unidentified: number };
function getUsage(month: string): Promise<{ month: string; rows: UsageRow[]; totals: Omit<UsageRow, "merchantId" | "merchantName" | "tier"> }>;
function usageToCsv(usage: Awaited<ReturnType<typeof getUsage>>): string;
```

## Work packages

| Package | Scope | Model | Runs |
|---|---|---|---|
| 12 | Libraries: CSV, time, merchant items, usage, with tests | Sonnet | First, alone |
| 13a | Merchant screens: layout, item list, item detail, export route, admin merchant picker | Sonnet | After 12, in parallel with 13b |
| 13b | Admin usage screen, its CSV route, admin bar link | Sonnet | After 12, in parallel with 13a |
| 14 | End-to-end verification in a real browser, fixes, README | Sonnet | Last |

Prompts are in `docs/agent-prompts/`.

## Verification

1. A merchant user signs in and lands on `/items`, showing their saved items newest first with thumbnails, and the per-grade counts.
2. Filter by one grade, by two grades, by a date range, and by a SKU, a title word and an order number: the table, the counts and the total follow; the URL holds the filters; paging keeps them.
3. An item saved at 23:30 and one at 00:30 business time fall on the correct days in the date filter.
4. Open an item: grade, action as saved, reasons, product, photos, answers with readable labels, operator and time. A photo opens full size. An unidentified item shows its note.
5. Export with filters: the file opens as UTF-8, has one row per matching item, and a note beginning with `=` is neutralised.
6. In-progress items appear nowhere: not in the list, the counts, the detail route, the export or the usage.
7. Access: a merchant user cannot see another merchant's items by changing the item id, the page number, or by adding `?merchant=`; an operator is sent away from `/items`; a merchant user is sent away from `/admin/usage`; signed-out requests go to the login page, and the export and usage CSV routes give nothing.
8. An admin picks a merchant on `/items` and sees that merchant's items, detail and export.
9. `/admin/usage` for the current month shows each merchant with tier, total, per-grade split and unidentified count, matching the database; a month with no items shows zeros; the CSV matches the table.
10. `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` and `pnpm build` pass.

## Left for step 5

The 100-garment bench test, fixes from it, the operator walkthrough, the backup and restore test, hosting, and go-live with the three pilot merchants.
