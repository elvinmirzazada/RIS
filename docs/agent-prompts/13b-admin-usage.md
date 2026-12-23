# Package 13b: admin usage screen

Model: Sonnet. Runs after package 12, in parallel with package 13a.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-step-4-merchant-dashboard.md`, `src/lib/usage.ts`, `src/lib/time.ts`, `src/lib/session.ts`, `src/app/admin/layout.tsx`, `src/app/admin/merchants/page.tsx` (table style) and `src/app/admin/catalog-template/route.ts` (an existing admin download route). Read `node_modules/next/dist/docs/` for route handlers and `searchParams` before writing.

## Files you own

`src/app/admin/usage/**` and the link in `src/app/admin/layout.tsx`. Package 13a owns `src/app/items/**`; do not touch it or the libraries.

## Tasks

1. Add "Usage" to the admin top bar, and make the bar's links consistent in order: Merchants, Users, Usage, Scan.
2. `src/app/admin/usage/page.tsx`: `requireRole("ADMIN")`; the month from `?month=YYYY-MM`, defaulting to `currentMonth()`; an invalid month falls back to the current one.
   - A GET form with `<input type="month">` and "Show", plus "Previous month" and "Next month" links (no next link beyond the current month).
   - The table from `getUsage`: merchant (linking to `/admin/merchants/<id>`), tier in plain words (Check, Prepare, List-ready), total items, one column per grade A, B, C, D, X, and unidentified; numbers right-aligned with tabular figures; a bold total row. A merchant with no items in the month shows zeros, greyed.
   - A note under the table in one sentence: counts are saved items by save date in the business time zone (name it from `APP_TIME_ZONE`), and the tier is the merchant's current tier.
   - "Download CSV" linking to `/admin/usage/export?month=...`.
3. `src/app/admin/usage/export/route.ts`, GET: `getSession()`; signed out answers 401 with no body, any role other than ADMIN 403; the same month parsing; `usageToCsv`; `text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="usage-<month>.csv"`, `Cache-Control: no-store`.
4. Plain Tailwind in the style of the other admin screens.

## Done when

- Verified against a running server with throwaway data (two merchants on different tiers with saved items across grades, one unidentified, one in-progress, and one saved in the previous month, created by a scratchpad script with direct inserts and chosen `savedAt` values): the current month shows the right numbers for your merchants and excludes the in-progress and last-month items; the previous month shows the one item; a far past month shows zeros; the CSV matches the table; the month links work and "Next month" is absent on the current month; `?month=garbage` shows the current month; an operator and a merchant session are redirected from the page and get 403 from the export; a signed-out request gets 401 from the export. Check the page in a real browser and take a screenshot.
- `pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test` pass. If a failure comes only from files that package 13a owns, report it and do not edit them. Do not run `pnpm build`; package 14 runs it.
- Delete the throwaway data you created. Report exactly how you exercised each point and what you could not exercise.
