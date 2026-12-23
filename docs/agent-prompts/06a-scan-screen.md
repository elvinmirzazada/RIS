# Package 6a: scan screen, merchant selector, unidentified screen

Model: Sonnet. Runs after package 5, in parallel with package 6b.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-step-2-scan-and-match.md`, `src/lib/scan/lookup.ts`, `src/lib/items.ts`, `src/lib/session.ts`, `src/app/admin/layout.tsx`, and the form and action pattern in `src/app/admin/merchants/` (page, actions, client form). Read `node_modules/next/dist/docs/` for cookies, redirects in server actions, and `searchParams` before writing.

## Files you own

`src/app/scan/layout.tsx`, `src/app/scan/page.tsx`, `src/app/scan/actions.ts`, `src/app/scan/unidentified/**`, components you add directly in `src/app/scan/` (not in the `check/` or `items/` subfolders), `src/lib/scan/current-merchant.ts`, and the one-line link in `src/app/admin/layout.tsx`. Package 6b owns `src/app/scan/check/**` and `src/app/scan/items/**`; do not touch them, and do not change the libraries from package 5.

## Tasks

1. `src/app/scan/layout.tsx`: `requireRole("OPERATOR", "ADMIN")`. A top bar with the app name, the signed-in email, sign-out (reuse `src/components/sign-out-button.tsx`), and for admins a link back to `/admin/merchants`. Every page under `/scan` must also call `requireRole("OPERATOR", "ADMIN")` itself, as must every action.
2. Add a "Scan" link to the admin top bar in `src/app/admin/layout.tsx`.
3. Current merchant, `src/lib/scan/current-merchant.ts`: `getCurrentMerchantId()` reads a cookie (`scan_merchant`) and returns the id only if that merchant still exists; `setCurrentMerchant` is a server action in `src/app/scan/actions.ts` that validates the id, sets the cookie (httpOnly, sameSite lax, path `/scan`, one year) and revalidates. Package 6b imports `getCurrentMerchantId` from this exact path.
4. `src/app/scan/page.tsx`:
   - Merchant selector at the top (all merchants by name). With only one merchant, select it automatically. Until a merchant is chosen, the scan input is disabled with a hint.
   - One large text input, name `code`, in a GET form to `/scan`, autofocused, `autoComplete="off"`, `autoCapitalize="off"`, `spellCheck={false}`, `inputMode="text"`, `enterKeyHint="search"`. A handheld scanner types the code and sends Enter, which submits the form. A small client component keeps focus on the input: on mount, after navigation, and when the operator taps empty page background; it must not steal focus from the merchant selector or any other control being used.
   - With `?code=` present, call `lookupCode`:
     - `match`: redirect straight to `/scan/check/<productId>`.
     - `candidates`: list them as large tappable rows (thumbnail of the first photo with a plain lazy `img`, title, SKU, EAN, size, colour, "inactive" badge), each linking to `/scan/check/<productId>`; show "showing 20 of N, type more to narrow" when there are more.
     - `none`: a clear "No product found for <code>" message; when `otherMerchants` is not empty, name them ("This code is in the catalog of X. Check the selected merchant."); and a large link "Record as unidentified" to `/scan/unidentified?code=<code>`.
   - Always show a smaller "Record as unidentified" link, and below it "In progress": the operator's items from `listInProgressItems`, each linking to `/scan/items/<id>`, with time, merchant and product title (or "Unidentified").
5. `src/app/scan/unidentified/page.tsx` and its client form: shows the selected merchant (redirect to `/scan` if none), a required note textarea prefilled with `Code: <code>` when a code came in the URL, and a save button. The action calls `createUnidentifiedItem` with the session user's id and the current merchant, then redirects to `/scan/items/<itemId>`.
6. Layout for a tablet: targets at least 44px high, the scan input at least 56px with large text, readable at arm's length, works in portrait and landscape. Plain Tailwind in the style of the admin screens.

## Done when

- Verified against a running server with an operator session: selecting a merchant sets the cookie; `?code=<EAN from samples/catalog-example.csv>` answers with a redirect to the check route (that route may not exist yet if 6b is still working; the redirect target is what you verify); a title word lists candidates; an unknown code shows the not-found message; the unidentified form creates an item with no product; a merchant-role session is redirected away from `/scan` and `/scan/unidentified` and its direct action POSTs change nothing.
- `pnpm lint` and `pnpm exec tsc --noEmit` pass, and `pnpm test` passes. If a failure comes only from files under `src/app/scan/check/` or `src/app/scan/items/`, report it and do not edit them. Do not run `pnpm build` (6b shares the build folder); package 7 runs it.
- Delete the test users and items you created. Report exactly how you exercised the pages and what you could not exercise.
