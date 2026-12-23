# Package 14: end-to-end verification of step 4, fixes and README

Model: Sonnet. Runs last in step 4, alone.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-step-4-merchant-dashboard.md`, then `src/lib/merchant-items.ts`, `src/lib/usage.ts`, `src/lib/csv.ts`, `src/lib/time.ts`, all of `src/app/items/**` and `src/app/admin/usage/**`.

You did not write this code. Packages 13a and 13b were written in parallel by agents who never saw each other's work. Your job is to find what does not work when the pieces meet, fix it, and report honestly.

## Tasks

1. Review as a reader first. The risk that matters most in this step is one merchant seeing another merchant's data. Trace every query in `src/app/items/**` back to where its merchant id comes from and confirm it can only be the session's merchant for a merchant user. Look for: a page, route or link that takes a merchant id, item id or photo id and skips the scope helper; the export route applying different filters or scope than the page; in-progress items leaking into a count, the list, the detail, the export or the usage; filters lost on paging, on "Back to items" or in the export link; dates shown or filtered in the server's zone instead of `APP_TIME_ZONE`; internal names (`style_match`, `no_flaws`, `LIST_READY`) shown to a merchant; inconsistent top bars between `/items`, `/admin` and `/scan`.
2. Build realistic data with a scratchpad script: two throwaway merchants with a merchant user each and a small catalog; through the real libraries where possible (`createCheckedItem`, `savePhoto`, `finalizeItem`), and direct updates of `savedAt` to spread about 120 saved items for the first merchant over three months including days around a month boundary, covering every grade, unidentified items, items with flaws, an order number on some, a note starting with `=` on one, and a few in-progress items; a handful of items for the second merchant.
3. Run the plan's verification list, steps 1 to 10, in a real browser for the screens (a scratchpad folder with `puppeteer-core` driving the installed Google Chrome headless with its own temporary profile; reuse an earlier agent's folder if its modules still load) and over plain HTTP for the access checks and downloads. Open the exported CSV by parsing it with `csv-parse` and compare the row count and a few rows with the database.
4. Extra checks:
   - The whole product in one pass, as the roadmap describes it: as an operator scan a product of the throwaway merchant, answer the checklist, add photos, save; then as that merchant's user find the item on `/items` by its order number, open it, and see the same grade, action and photos. This is the MVP's core promise; report it plainly.
   - With about 120 items: paging, per-grade counts and totals agree with the database for three different filter combinations.
   - `/items?page=999`, `/items?grade=Z&from=notadate&to=2027-13-45&q=%25%25`, and a 2,000-character `q` behave sensibly.
   - A merchant user requests `/photos/<id>` of the other merchant's item: 404.
   - Usage totals for each of the three months equal the database counts; the usage CSV parses and matches.
   - Screenshots at a laptop viewport (1440 by 900) and tablet landscape (1180 by 820) of the item list, a filtered list, the item detail, and the usage page, into the scratchpad; name the paths in your report.
5. Fix what you find. Keep fixes small and inside step 4 files; a needed change in earlier code or the schema is described in the report and not made, unless it is a one-line bug.
6. `README.md`: a "Merchant dashboard" section (how a merchant user is created and linked to a merchant, what they see, filters, export columns, that photo links in the export need a sign-in) and a "Usage for invoicing" section (what is counted, the month and time zone rule, `APP_TIME_ZONE`, that the tier shown is the current one).
7. Final state: delete every throwaway user, merchant, product, item, answer and photo, and their files; delete only the sessions of users you created; leave the Demo Merchant with its 12 products, the existing admin and operator users, and no `./storage` folder unless one existed when you started. Stop only a server and a browser you started.

## Done when

`pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` and `pnpm build` pass, and your report lists each verification step and extra check as ran and passed, ran and failed, or not run (with the reason), every fix you made (file and what changed), screenshot paths, and the final database counts.
