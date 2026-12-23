# Action plan: MVP step 2, Scan and match (weeks 3 to 4)

## Goal

Roadmap exit test: *after week 4 a garment can be scanned and checked*. An operator scans a barcode (or types a SKU or title), sees the catalog product beside a checklist, answers every check, and the answers are stored on a new item. Photos, the grade and the result screen are step 3; the merchant dashboard is step 4.

## What exists from step 1

- Logins and roles (`requireRole`, `homeFor`), merchants, users, catalog import, product list.
- `searchProducts` in `src/lib/catalog/search.ts`, written to be reused here.
- Tables `Item`, `Answer`, `Photo` already exist. **No schema change is needed in this step.**
- `/scan` is a placeholder page for the operator.

## Decisions

| Topic | Decision | Reason |
|---|---|---|
| Which merchant | The operator picks the merchant they are working on at the top of the Scan screen; it is remembered in a cookie. Scan and search look only in that merchant's catalog. | Returns arrive in batches per merchant, and the same EAN can exist in two catalogs. |
| Code in another catalog | If a code is not found but matches another merchant exactly, the screen says which one. | Catches a wrong merchant selection quickly. |
| What a scan matches | Exact EAN first, then exact SKU, then the text search. | Labels carry either code; a typed title falls through to search. |
| Inactive products | Still matched, shown with an "inactive" badge. | Returned garments may be from last season's catalog. |
| When the item is created | When the checklist is submitted, with status `IN_PROGRESS` and no grade. | Step 3 adds photos and the grade and sets `SAVED`. |
| Unidentified garment | A button records an item with no product and a required note. | Step 3 adds its photos and grade X. |
| Who can use it | Operators, and admins too (link in the admin bar). | During the pilot the founder is often both. |
| Checklist definition | Fixed in code in one file, `src/lib/checklist.ts`. | Matches "one default rule set built into the code"; step 3's grade rules read the same names. |

## Checklist (first version)

Every check needs an answer before the item can be saved.

| Group | Check name | Question | Answers |
|---|---|---|---|
| Style | `style_match` | Same style as the catalog photos? | yes, no |
| Style | `colour_match` | Colour is *{colour}*? (only when the product has a colour) | yes, no |
| Size | `size_match` | Size label says *{size}*? (only when the product has a size) | yes, no, no_label |
| Label | `brand_label` | Brand label present? | present, missing |
| Label | `care_label` | Care label present? | present, missing |
| Label | `tags` | Hang tags attached? | attached, removed |
| Parts | `part:<name>` | One per expected part of the product, e.g. *belt* | present, missing |
| Condition | `worn` | Signs of wear or washing? | no, yes |
| Condition | `condition` | Overall condition | no_flaws, minor_flaw, needs_cleaning_or_repair, not_sellable |
| Condition | `flaws` | Which flaws? (several) Required when condition is not `no_flaws`, must be empty otherwise | stain, hole_or_tear, odour, pilling, missing_button, broken_zip, other |

Optional fields on the same form: order number, note.

This list is a starting point to adjust after the 100-garment test.

## Screens

| Route | What it does |
|---|---|
| `/scan` | Merchant selector; one large input kept in focus (a handheld scanner types the code and presses Enter); result is a direct jump to the check screen on an exact match, a list of candidates for a text search, or a "not found" message with the unidentified button. Below: the operator's last items in progress. |
| `/scan/check/[productId]` | Side by side on a tablet in landscape: catalog photos and attributes on the left, checklist on the right. Large touch targets. Save is refused until every check is answered, with the missing ones marked. |
| `/scan/unidentified` | Note field and a save button; creates an item with no product. |
| `/scan/items/[id]` | Summary of the saved answers, a line saying photos and grading arrive in step 3, and a button back to Scan with the input focused. |

## Library contracts

Fixed here so the agents can work in parallel.

```ts
// src/lib/checklist.ts
type CheckGroup = "style" | "size" | "label" | "parts" | "condition";
type CheckDef = { name: string; group: CheckGroup; label: string; options: { value: string; label: string }[] };
const FLAW_TYPES: { value: string; label: string }[];
function buildChecklist(product: { size: string | null; colour: string | null; expectedParts: unknown }): CheckDef[];
function validateAnswers(checks: CheckDef[], answers: Record<string, string>, flaws: string[]):
  | { ok: true; answers: { checkName: string; result: string }[] }   // includes a "flaws" entry (comma-joined, sorted) when any
  | { ok: false; error: string; missing: string[] };

// src/lib/scan/lookup.ts
function lookupCode(input: { merchantId: string; code: string }): Promise<
  | { kind: "match"; product: Product }
  | { kind: "candidates"; products: Product[]; total: number }
  | { kind: "none"; otherMerchants: { id: string; name: string }[] }>;

// src/lib/items.ts
type ItemResult = { ok: true; itemId: string } | { ok: false; error: string; missing?: string[] };
function createCheckedItem(input: { operatorId: string; productId: string; answers: Record<string, string>; flaws: string[]; note?: string; orderNumber?: string }): Promise<ItemResult>;
function createUnidentifiedItem(input: { operatorId: string; merchantId: string; note: string }): Promise<ItemResult>;
function listInProgressItems(operatorId: string, limit?: number): Promise<ItemSummary[]>;
function getItemDetails(itemId: string): Promise<ItemDetails | null>;   // item, product, merchant, answers
```

## Work packages

| Package | Scope | Model | Runs |
|---|---|---|---|
| 5 | Libraries: checklist, lookup, items, with tests | Sonnet | First, alone |
| 6a | Scan screen, merchant selector, scan layout, unidentified screen, admin bar link | Sonnet | After 5, in parallel with 6b |
| 6b | Check screen (side by side) and item summary screen | Sonnet | After 5, in parallel with 6a |
| 7 | End-to-end verification, fixes, README | Sonnet | Last |

Prompts are in `docs/agent-prompts/`.

## Verification

1. Sign in as an operator; pick Demo Merchant.
2. Type an EAN from the sample catalog and press Enter: the check screen opens for that product.
3. Type a SKU: same. Type a title word: a candidate list appears; picking one opens the check screen.
4. Type an unknown code: "not found" with the unidentified button. A code that exists only in another merchant names that merchant.
5. On the check screen, save with one check unanswered: refused, the missing check is marked. Pick a condition other than "no flaws" without a flaw: refused.
6. Answer everything and save: an `Item` with status `IN_PROGRESS` and one `Answer` row per check exists; the summary shows the answers; "Back to scan" returns with the input focused.
7. Record an unidentified item with a note: an item with no product exists.
8. A merchant user is refused on every `/scan` page and action; an operator cannot check a product id that does not exist.
9. `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` and `pnpm build` pass.

## Left for step 3

Photos (four fixed shots), grade rules from these answers, the result screen with the merchant's action, status `SAVED`, and resuming an in-progress item.
