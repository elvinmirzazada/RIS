# Package 10b: result screen, finalise and discard, item page

Model: Sonnet. Runs after package 9, in parallel with package 10a.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-step-3-photos-and-grading.md`, `src/lib/items.ts`, `src/lib/grading.ts`, `src/lib/photos/shots.ts`, `src/lib/checklist.ts`, `src/lib/session.ts`, `src/app/scan/items/[id]/page.tsx` as it is now, `src/app/scan/check/[productId]/actions.ts` and `src/app/scan/actions.ts`. Read `node_modules/next/dist/docs/` for redirects from server actions and route params before writing.

## Files you own

`src/app/scan/items/[id]/page.tsx`, `src/app/scan/items/[id]/result/**`, `src/app/scan/items/[id]/actions.ts`, and one redirect line each in `src/app/scan/check/[productId]/actions.ts` and `src/app/scan/actions.ts`. Package 10a owns `src/app/scan/items/[id]/photos/**` and `src/app/photos/**`; do not touch them or the libraries. Photos are shown with `<img src="/photos/<photoId>">`, a route 10a is writing now; it may not exist yet while you work.

## Tasks

1. Redirects: after a successful checklist save and after a successful unidentified save, go to `/scan/items/<itemId>/photos` instead of `/scan/items/<itemId>`.
2. `src/app/scan/items/[id]/actions.ts`: `finalizeItemAction` and `discardItemAction`, each `requireRole("OPERATOR", "ADMIN")` first, the item id bound from the page (validated as a non-empty string), the actor taken from the session, never from the form. Finalise: on success redirect to `/scan`; on failure return the error, and when `missingShots` is present the state carries it so the page can link back to the photos screen. Discard: on success redirect to `/scan`.
3. `src/app/scan/items/[id]/result/page.tsx`: `requireRole`; `getItemProgress` with the session user; `notFound()` on null; saved item redirects to `/scan/items/<id>`; if `missingShots` is not empty redirect to the photos screen.
   - The grade as a very large letter in a coloured block (A green, B lime or yellow-green, C amber, D red, X grey), with text contrast that is readable; the colour must never be the only signal, so the letter and a short name ("Grade B") are always there.
   - "Why": the reasons as a list; for grade A the line "Matches the catalog, tags attached, no flaws."
   - "What to do": the merchant's action for the grade, prominent, since this is the instruction the operator follows with the garment in hand.
   - The product line (or "Unidentified garment" with the note) and the photo thumbnails with their shot labels.
   - A sticky footer: "Save and scan next" (primary, a form with the finalise action and a pending state), "Back to photos" (secondary link), and "Discard item" (a quiet destructive control that asks for confirmation before it submits).
4. `src/app/scan/items/[id]/page.tsx`, replacing the current summary: `requireRole`; `getItemProgress`; `notFound()` on null. In progress: redirect to the photos screen when shots are missing, else to the result screen. Saved: a read-only summary with the grade block, the action text stored on the item (`gradeAction`, not the merchant's current map), the reasons, product line, time saved, operator, order number, note, the answers with their labels as now, the photos, and a large "Back to scan" link. Keep the existing rule that an operator sees only their own items and an admin any.
5. The heading problem noted in step 2: a saved unidentified item must not say "Check saved"; use wording that fits both cases.
6. Tablet rules: targets at least 44px, plain Tailwind in the style of the check screen; the result screen must be readable at arm's length.

## Done when

- Verified against a running server with an operator session and throwaway in-progress items created through `createCheckedItem` and `createUnidentifiedItem`, with photos added through `savePhoto` in a scratchpad script (using images generated with `sharp`): the checklist save and the unidentified save now redirect to the photos route; the item page forwards to photos when shots are missing and to result when complete; the result page shows the right grade, reasons and action for at least an A, a B and an X item; finalise sets the item to saved with grade, action and time and redirects to `/scan`; a second finalise is refused; finalise with a missing required photo is refused and nothing changes; discard removes the item, its answers, photo rows and files; another operator gets 404 on every page and its direct action posts change nothing; a merchant-role session is redirected away; a saved item's page shows the stored action even after the merchant's action map is changed.
- `pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test` pass. If a failure comes only from files that package 10a owns, report it and do not edit them. Do not run `pnpm build`; package 11 runs it.
- Delete the throwaway users, items and photo files you created, and restore anything you changed on a merchant. Report exactly how you exercised each point and what you could not exercise.
