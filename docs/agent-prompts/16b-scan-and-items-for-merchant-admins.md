# Package 16b: scan and items areas with company scoping

Model: Sonnet. Runs after package 15, in parallel with package 16a.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-merchant-admins-and-companies.md`, `src/lib/access.ts`, `src/lib/scan/lookup.ts`, `src/lib/scan/current-merchant.ts`, `src/lib/items.ts`, `src/lib/session.ts`, and all of `src/app/scan/**` and `src/app/items/**` as they are now. Read `node_modules/next/dist/docs/` for anything you change in pages, route handlers or server actions.

## Files you own

`src/app/scan/**`, `src/app/items/**` and `src/app/photos/**`. Package 16a owns `src/app/admin/**`; do not touch it or the libraries (if a library function is missing something you need, say so in your report and work around it in your own files).

## Rule for this package

Every page, action and route asks the access library, with the session user as the actor. A merchant, product or item outside the actor's reach behaves exactly like one that does not exist. The role opens the door; the access library decides what is inside.

## Tasks

1. Scan area roles: every `requireRole("OPERATOR", "ADMIN")` in `src/app/scan/**` and the upload route's role check also allow `MERCHANT_ADMIN`.
2. Scan layout: the "Back to admin" link shows for platform admins and merchant admins.
3. Scan page: the merchant selector lists `listAccessibleMerchants(actor)`; with merchants from more than one company (platform admin, platform operator) show the company name with each merchant; `setCurrentMerchant` refuses a merchant the actor cannot access with the same "Merchant not found" result; `getCurrentMerchantId(actor)`; `lookupCode` with the actor. An operator with no accessible merchant sees a clear message instead of a selector.
4. Check screen `/scan/check/[productId]`: `notFound()` unless `canAccessMerchant(actor, product.merchantId)`; the save action relies on the library's check and shows its error.
5. Unidentified screen and action: the current merchant comes from `getCurrentMerchantId(actor)`.
6. Items area: `requireRole("MERCHANT", "MERCHANT_ADMIN", "ADMIN")`. `resolveScope` in `src/app/items/scope.ts`: a merchant viewer as now; a merchant admin and a platform admin get the picker, limited to `listAccessibleMerchants(actor)`, and a `merchant` parameter naming a merchant outside it is treated as unknown. With exactly one accessible merchant, a merchant admin goes straight to it. The layout shows "Back to admin" for both admin roles. The export route allows the same three roles and uses the same scope.
7. Photo route: no change expected, since the library decides; confirm a merchant admin's own company photo loads on the item report and say so.
8. Wording as elsewhere: "merchant" for a branch, "company" for the group.

## Done when

- Verified against a running server with throwaway data named with the prefix `T16b` (two companies A and B, each with a merchant admin, two merchants with a small catalog, an operator belonging to the company and a viewer; plus a platform operator with no company): in a real browser, operator A sees only A's two merchants in the selector, scans a product, answers the checklist, adds photos and saves; merchant admin A does the same through the Scan link, then finds the item under Items with the picker showing only A's merchants and opens its report with photos. Over plain HTTP: operator A gets 404 for the check screen of a B product, `setCurrentMerchant` with a B merchant is refused, a forged `scan_merchant` cookie naming a B merchant is ignored, a code that exists only in B's catalog shows plain "No product found" with no merchant name, and a direct post of the check save for a B product creates nothing; merchant admin A gets nothing of B from `/items`, `/items/<B item id>`, `/items/export` and `/photos/<B photo id>`, with and without `?merchant=<B id>`; the platform operator sees all four merchants and gets the other-catalog hint; a merchant viewer behaves as before.
- `pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test` pass. If a failure comes only from files that package 16a owns, report it and do not edit them. Do not run `pnpm build`; package 17 runs it.
- Delete the throwaway data and photo files you created. Report exactly how you exercised each point and what you could not exercise.
