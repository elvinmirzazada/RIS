# Package 5: checklist, lookup and item libraries

Model: Sonnet. Runs first in step 2, alone. No UI.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-step-2-scan-and-match.md`, `prisma/schema.prisma`, `src/lib/catalog/search.ts`, `src/lib/catalog/import.test.ts` (for the database test style) and `src/lib/users.ts`.

The plan's "Library contracts" section is binding: packages 6a and 6b are written against those names and shapes. Export exactly those functions and types. You may add fields or helpers, not rename or reshape. Do not change the Prisma schema; if you believe it must change, stop and say so in your report.

## Files you own

`src/lib/checklist.ts`, `src/lib/scan/**`, `src/lib/items.ts` and their test files.

## Tasks

### `src/lib/checklist.ts` (pure, no database)

- `buildChecklist(product)`: returns the checks in the order of the plan's checklist table. `colour_match` only when the product has a colour; `size_match` only when it has a size; one `part:<name>` check per expected part (narrow `expectedParts` from Json safely; ignore non-strings and blanks). Labels are full operator-facing questions with the product value filled in, for example `Size label says M?`. Option labels are short and readable (`Yes`, `No`, `No label`, `Needs cleaning or repair`).
- The `flaws` multi-select is not part of the `CheckDef[]` list; export `FLAW_TYPES` for it, and export the name constants other code needs (for example `CONDITION_CHECK = "condition"`, `NO_FLAWS = "no_flaws"`).
- `validateAnswers(checks, answers, flaws)`: every check must have an answer that is one of its option values; unknown answer keys are an error, not ignored; flaws must each be a known flaw type, at least one when condition is not `no_flaws`, none when it is. On failure `missing` lists the check names without a valid answer (and `"flaws"` when that is the problem) and `error` is one readable sentence. On success return one entry per check in checklist order, plus a final `{ checkName: "flaws", result }` with the flaw values sorted and comma-joined when there are any.

### `src/lib/scan/lookup.ts`

`lookupCode({ merchantId, code })`, following the plan's decisions:

1. Trim the code. Empty gives `{ kind: "none", otherMerchants: [] }`.
2. Exact `ean` within the merchant: one product gives `match`, several give `candidates`.
3. Otherwise exact `sku` within the merchant (case-insensitive through the database collation): `match`.
4. Otherwise `searchProducts` with the code as the query, first 20: any results give `candidates` with the true `total`.
5. Otherwise `none`, with `otherMerchants` listing merchants (id and name) that have a product whose `ean` or `sku` equals the code exactly.

Inactive products are included everywhere. Scanners sometimes add stray whitespace or a trailing line break; a 12-digit UPC-A code should also match a stored 13-digit EAN that is the same code with a leading zero, and the reverse.

### `src/lib/items.ts`

- `createCheckedItem(input)`: load the product (unknown id is `{ ok: false }`); build its checklist; validate; in one transaction create the `Item` (merchant from the product, `operatorId`, `status: IN_PROGRESS`, no grade, trimmed note and order number or null, order number at most 100 characters, note at most 2,000) and its `Answer` rows. Check that the operator user exists and has role OPERATOR or ADMIN.
- `createUnidentifiedItem(input)`: note required after trimming (at most 2,000); merchant must exist; creates an `Item` with no product and no answers, `IN_PROGRESS`.
- `listInProgressItems(operatorId, limit = 10)`: that operator's `IN_PROGRESS` items, newest first, each with id, scannedAt, merchant name, and product title, sku, size and colour (null for unidentified).
- `getItemDetails(itemId)`: the item with merchant, product (or null), operator name and answers; null when not found. Export the `ItemSummary` and `ItemDetails` types.

### Tests

- `checklist.test.ts`: checks built for a product with and without size, colour and parts; order; blank or non-string parts ignored; all answered passes; one missing fails and is named; invalid option fails; unknown key fails; flaw rules in both directions; flaws sorted in the output.
- `scan/lookup.test.ts` (Docker database, own merchants created and deleted per test file): EAN match; SKU match with different letter case; UPC-A against EAN-13 with leading zero; whitespace; title text gives candidates; inactive product still matched; unknown code gives none; code that exists only in a second merchant is reported in `otherMerchants` and is not matched; duplicate EAN within a merchant gives candidates.
- `items.test.ts` (Docker database): checked item creates the right rows; missing answer creates nothing; unknown product; merchant-role user refused as operator; unidentified item with and without a note; in-progress list is scoped to the operator and ordered; details include answers.

## Done when

`pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test` pass. Your report lists the exact exported names, types and option values, because the UI packages copy them.
