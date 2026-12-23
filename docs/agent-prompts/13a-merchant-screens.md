# Package 13a: merchant item list, item detail and export

Model: Sonnet. Runs after package 12, in parallel with package 13b.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-step-4-merchant-dashboard.md`, `src/lib/merchant-items.ts`, `src/lib/time.ts`, `src/lib/session.ts`, `src/app/items/page.tsx` as it is now, `src/app/admin/layout.tsx`, `src/app/admin/merchants/[id]/products/page.tsx` (the existing list, search and paging pattern) and `src/app/scan/items/[id]/result/grade-block.tsx` (the grade block and colours to reuse). Read `node_modules/next/dist/docs/` for route handlers, `searchParams`, and `notFound` before writing.

## Files you own

`src/app/items/**`. Package 13b owns `src/app/admin/usage/**` and the admin layout; do not touch them or the libraries. To reuse the grade block from the scan screens, import it; if it needs a small change to be reusable, move it to `src/components/` and update its existing imports, and say so in your report.

## Tasks

1. Merchant scope, one helper in `src/app/items/scope.ts` used by every page and route here: takes the session user and the `merchant` search parameter and returns the merchant (id and name) to show, or says what to do instead.
   - Role MERCHANT: always the user's own `merchantId`; a `merchant` parameter is ignored. A merchant user with no merchant is an error page, not a crash.
   - Role ADMIN: the `merchant` parameter if it names an existing merchant; otherwise the page shows only a merchant picker.
   - Role OPERATOR: `requireRole("MERCHANT", "ADMIN")` has already sent them away.
   - The merchant id used in any query comes only from this helper.
2. `src/app/items/layout.tsx`: `requireRole("MERCHANT", "ADMIN")`; a top bar with the app name, the merchant's name for a merchant user, the signed-in email, sign-out, and for admins a link back to `/admin/merchants`.
3. `src/app/items/page.tsx`, replacing the placeholder: `requireRole("MERCHANT", "ADMIN")`, scope, `parseItemFilters`, `listMerchantItems`.
   - For admins, a merchant picker (GET form) above everything; every link and form on the page keeps the `merchant` parameter.
   - Filter bar as one GET form: grade as five toggle chips (checkboxes named `grade`) each showing its count from `gradeCounts`, date from and to (`type="date"`), a search box "SKU, title or order number", "Apply" and a "Clear" link. The current filters are reflected in the controls.
   - A line "N items" and an "Export CSV" link to `/items/export` with the same filters.
   - The table: thumbnail (plain lazy `img` from `/photos/<id>`, lint rule silenced on that line only, a neutral box when there is none), saved date and time with `formatDateTime`, grade as a small coloured badge with the letter, product title (or "Unidentified"), SKU, size, colour, order number, action. The whole row leads to `/items/<id>` through a real link on the title and the thumbnail.
   - Paging as on the products page: "Showing X to Y of N", previous and next, filters kept, an out-of-range page redirects to the last page.
   - Empty states: no saved items at all ("No inspected items yet."), and no match for the filters, with the clear link.
4. `src/app/items/[id]/page.tsx`: `requireRole`, scope, `getMerchantItem`; `notFound()` on null, so another merchant's item and an in-progress item look the same as a missing one. A "Back to items" link that keeps the filters the user came with (carry them in the query string of the detail link). Content in this order: grade block and the action taken; reasons; the matched product with its first catalog photo, SKU, EAN, size, colour, brand (or "Unidentified garment" and the note); the inspection photos, large, each a link that opens the photo full size in a new tab, with its shot label; the checklist answers as a two-column list of question and answer, flaws listed; order number, note, operator, checked and saved times.
5. `src/app/items/export/route.ts`, GET: session through `getSession()` (no redirect in a route handler): signed out answers 401 with no body; operator 403; then scope and filters exactly as the page; `exportMerchantItems` with `baseUrl` taken from the request's own origin; answer `text/csv; charset=utf-8` with `Content-Disposition: attachment` and a filename like `items-<merchant-slug>-<from>-to-<to>.csv` (or `-all`), `Cache-Control: no-store`. When `truncated` is true add the header `X-Truncated: true`.
6. Wide table on a laptop, usable on a tablet; plain Tailwind in the style of the admin screens. Merchants are not trained users: labels in plain words, no internal check names or enum values on screen.

## Done when

- Verified against a running server with throwaway data (two merchants with a merchant user each, products, and saved and in-progress items with photos, created by a scratchpad script through the libraries and direct inserts with chosen `savedAt` values): the plan's verification steps 1 to 8, in a real browser for the screens and over plain HTTP for the access checks and the export. In particular: a merchant user gets 404 for the other merchant's item id, sees no other merchant's rows on any page number, and `?merchant=<other id>` changes nothing for them in the list, the detail or the export.
- `pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test` pass. If a failure comes only from files that package 13b owns, report it and do not edit them. Do not run `pnpm build`; package 14 runs it.
- Delete the throwaway data and files you created. Report exactly how you exercised each point, with screenshot paths of the list (unfiltered, filtered, empty) and the detail page, and what you could not exercise.
