# Package 23: finding saved items

Read `00-conventions.md`, `docs/design-system.md` and `AGENTS.md` first.

## Problem

The owner scanned and saved items and then could not find them anywhere. Saved items exist only on `/items`, and:

- an operator cannot open `/items` at all and has no list of what they saved (the scan page lists only items in progress);
- the platform admin can open `/items` but no menu links to it (only the merchant admin's menu has "Items");
- nobody in the scan area has a link to the saved items, and after "Save and scan next" nothing says where the item went.

## Build

1. **Operator's saved items** (`/scan/saved`, menu entry "Saved items" in the scan area for every role admitted there):
   - a library function in `src/lib/items.ts` listing SAVED items of one merchant, newest first, saved by any operator (the owner decided this: operators see everything saved for the merchant, not only their own). The merchant is the one currently selected for scanning (`getCurrentMerchantId(actor)`), checked with `canAccessMerchant`; the page has the same merchant selector as the scan page when the actor can reach more than one. Day filter (today by default in `APP_TIME_ZONE`, plus "yesterday", "last 7 days" and "all") and an optional "only mine" toggle, 50 per page. Tests include that a merchant outside the actor's scope and another company's items never appear;
   - the page: count for the period and per grade, then each item with thumbnail, time, grade badge, product title, SKU, size, merchant, and a link to the existing read-only saved item page `/scan/items/[id]`. Cards on small screens, table from `lg`, as the design system says. Empty state with a link to Scan.
   - Each row also shows who saved it. The read-only saved item page `/scan/items/[id]` and its photos must open for any saved item of a merchant the actor can access, not only the actor's own; check `getItemProgress`/`canChangeItem` and `readPhoto` and add a read-only access path through `src/lib/access.ts` if they refuse (changing or discarding stays limited as now). No edit or delete.
2. **Menus**: add "Items" to the platform admin's menu in `src/app/admin/layout.tsx` (merchant admins already have it), and for admins and merchant admins in the scan area's menu. For the platform admin `/items` must lead to the merchant picker and work from there; fix it if a page needs `?merchant=` and gives a bare 404 without it.
3. **After saving**: the confirmation the operator sees after "Save and scan next" (or the scan page they land on) shows a short status line naming the saved item with a link to it, and the scan page shows "Saved today: n" linking to `/scan/saved`.

Keep access rules in `src/lib/access.ts`; do not widen who can see what beyond the above. Viewers and merchant admins keep `/items` as it is.

## Verify

In headless Chrome with the demo users (password only from `DEMO_USER_PASSWORD` in the environment): as `bench@nordic.demo.test` save one new item through the whole flow, see the status line, find it under Saved items, open it; confirm it also lists the items saved earlier by other operators for Tallinn Store and that one of those opens with its photos; confirm `bench@urban.demo.test` sees none of them and gets a 404 on their addresses; as the platform admin (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`) reach it through the menu in at most three clicks; as `manager@nordic.demo.test` likewise. Phone, tablet and desktop sizes, no sideways scroll at 360 px. Remove the item you created. `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm build` pass.

## Report

Under 300 words: what was built, each check with its result, files changed, what was not checked.
