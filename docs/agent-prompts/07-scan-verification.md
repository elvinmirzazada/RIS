# Package 7: end-to-end verification of step 2, fixes and README

Model: Sonnet. Runs last in step 2, alone.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-step-2-scan-and-match.md`, then all of `src/app/scan/**`, `src/lib/checklist.ts`, `src/lib/scan/**` and `src/lib/items.ts`.

You did not write this code. Your job is to find what does not work when the pieces from packages 5, 6a and 6b meet, fix it, and report honestly.

## Tasks

1. Read the scan flow end to end as a reviewer and look for seams between the two UI packages: links that point to routes that do not exist, the merchant cookie not being honoured (for example, the check screen opening a product of a merchant other than the selected one is acceptable, but the summary and in-progress list must show the right merchant), focus not returning to the scan input after "Back to scan", inconsistent headings or button styles between the scan and check screens, missing role checks on any page or action, and any server action that trusts a user id, merchant id or operator id from the form instead of the session.
2. Run the plan's verification list, steps 1 to 9, against a running server, with a throwaway operator user and a throwaway merchant-role user. For step 4 create a second throwaway merchant with one product whose code is not in Demo Merchant.
3. Extra checks:
   - A scanner sends the code followed by Enter very fast, and the next scan may arrive while the page is still loading: confirm that submitting `/scan?code=...` twice in quick succession does not create anything by itself (only the checklist save creates an item) and that a double submit of the checklist save does not create two items. If it can, fix it in the simplest sound way and say how.
   - `/scan?code=` with 500 characters, with `%` and `_` characters, and with quotes behaves sensibly (no error page, `%` and `_` are not treated as wildcards).
   - The check screen for a product with no photos, no size, no colour and no expected parts renders and can be saved.
   - An admin can use the whole flow.
4. Fix what you find. Keep fixes small and inside the step 2 files; if a fix needs a change in step 1 code or the schema, describe it in the report and do not make it, unless it is a one-line bug.
5. `README.md`: add a short "Scanning and checking" section: how an operator account is created, how to pick the merchant, what a scan matches, and that a handheld scanner must be set to send Enter after the code.
6. Final state: delete every throwaway user, merchant, product and item, empty the `Session` table, and leave the Demo Merchant with its 12 sample products. Stop only a server you started.

## Done when

`pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` and `pnpm build` pass, and your report lists each verification step and extra check with its actual result, every fix you made (file and what changed), what you could not exercise and why, and the final database counts (users, merchants, products, items, answers, sessions).
