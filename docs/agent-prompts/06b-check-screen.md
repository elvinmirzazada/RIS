# Package 6b: side-by-side check screen and item summary

Model: Sonnet. Runs after package 5, in parallel with package 6a.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-step-2-scan-and-match.md`, `src/lib/checklist.ts`, `src/lib/items.ts`, `src/lib/session.ts`, and the form and action pattern in `src/app/admin/merchants/[id]/` (page, client form, actions). Read `node_modules/next/dist/docs/` for route params, `notFound`, and redirects from server actions before writing.

## Files you own

`src/app/scan/check/**` and `src/app/scan/items/**`. Package 6a owns everything else under `src/app/scan/` (layout, scan page, unidentified) and `src/lib/scan/current-merchant.ts`; do not touch them, and do not change the libraries from package 5. The `/scan` layout with the top bar comes from 6a; do not add your own.

## Tasks

1. `src/app/scan/check/[productId]/page.tsx`: `requireRole("OPERATOR", "ADMIN")`; load the product with its merchant; unknown id gives `notFound()`. Build the checks with `buildChecklist(product)`.
   - Two columns from the `md` breakpoint up (tablet in landscape), stacked below it.
   - Left, the catalog product: merchant name, title, an "inactive" badge when it applies, the first photo large with the other photos as thumbnails that swap the large one when tapped (plain `img`, lint rule silenced on those lines only; narrow `photoLinks` from Json safely; a neutral placeholder box when there are no photos), then the attributes as a definition list: SKU, EAN, size, colour, brand, material, expected parts. Size and colour are the values the operator compares against, so make them prominent.
   - Right, the checklist form (client component): checks grouped under headings Style, Size, Label, Parts, Condition in checklist order. Each check is its question with its options as large segmented buttons (real radio inputs underneath, so the form works with keyboard and without JavaScript state tricks); nothing is preselected. Below the condition check, the flaw types from `FLAW_TYPES` as large checkbox chips, shown only when a condition other than `no_flaws` is selected, and cleared when the operator goes back to `no_flaws`. Then optional "Order number" and "Note" fields. A sticky footer with "Save and continue" and a "Cancel" link back to `/scan`, plus a count such as "7 of 9 answered".
   - The left column should stay visible while the operator scrolls the checklist on a tablet (sticky).
2. `src/app/scan/check/[productId]/actions.ts`: `saveCheck(prev, formData)`: `requireRole("OPERATOR", "ADMIN")` first; collect the answers for exactly the check names posted and the flaws; call `createCheckedItem` with the session user's id; on `{ ok: false }` return the error and the `missing` names so the form marks those checks (red outline and the message in a `role="alert"` element, scrolled into view); on success redirect to `/scan/items/<itemId>`. The server result is the authority; the client-side count is only a convenience.
3. `src/app/scan/items/[id]/page.tsx`: `requireRole("OPERATOR", "ADMIN")`; `getItemDetails`; `notFound()` when missing; an operator may only open their own items, an admin any. Show: a confirmation heading ("Check saved"), merchant, product title with SKU, size and colour (or "Unidentified garment" and the note), time, order number, and the answers as a readable list using the check labels and option labels from `buildChecklist` and `FLAW_TYPES` (fall back to the raw value when a label is not found). One line: "Photos and grading are added in the next step." A large primary link "Back to scan" to `/scan`, autofocused so that Enter from a keyboard returns to scanning.
4. Touch targets at least 44px high; text readable at arm's length; plain Tailwind in the style of the admin screens.

## Done when

- Verified against a running server with an operator session and a product from the Demo Merchant's sample catalog (one with expected parts and one without): the page renders the right checks; submitting with one check unanswered returns the error and names it, and creates nothing; a condition other than `no_flaws` without a flaw is refused; a complete submission creates one `Item` (`IN_PROGRESS`, no grade) with one `Answer` per check plus `flaws` when given, and redirects to the summary, which shows the answers; an unknown product id and an unknown item id give 404; a second operator cannot open the first operator's item; a merchant-role session is redirected away from both routes and its direct action POST creates nothing.
- `pnpm lint` and `pnpm exec tsc --noEmit` pass, and `pnpm test` passes. If a failure comes only from files that package 6a owns, report it and do not edit them. Do not run `pnpm build` (6a shares the build folder); package 7 runs it.
- Delete the test users and items you created. Report exactly how you exercised the pages and what you could not exercise.
