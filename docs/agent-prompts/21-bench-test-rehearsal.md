# Package 21: bench test rehearsal

Read `00-conventions.md`, `docs/plan-step-5-test-and-go-live.md`, `docs/design-system.md` and `AGENTS.md` first.

## Goal

Before the owner spends a day at a real bench, prove in a browser that 100 garments go through the whole flow without an error, measure where time goes, fix what breaks, and hand the owner a protocol for the real test.

## Build and run

1. **Rehearsal script** (`scripts/bench-rehearsal.mjs`, run with headless Chrome at 1180 by 820, tablet landscape, touch enabled): signs in as an operator of a throwaway company (prefix `T21`, created and removed by the script; never use or change demo or owner data), with a 120-product catalog, and processes 100 garments through the real screens only (no direct database writes for the items):
   - mix: 55 clean (A), 20 minor flaw or tags removed (B), 10 needing repair or missing a part (C), 4 not sellable (D), 6 wrong item (X), 5 unidentified;
   - found by: 70 by EAN typed as a scanner does (fast keystrokes plus Enter), 15 by SKU, 10 by title search choosing from candidates, 5 not found;
   - three photos each, a fourth for flaws, files of about 3 MB like a tablet camera produces;
   - disturbances: 5 double taps on save, 3 page reloads in the middle of the checklist, 3 retakes of a photo, 2 items abandoned and resumed from the in-progress list, 2 discarded, 1 sign-out and sign-in mid-item, 1 pass with the network throttled to slow 3G for five items.
2. **Measure** per item and per step (scan to product, checklist, each photo upload, result, save): median, 90th percentile, worst. Count taps per item. Record every console error, failed request and server error.
3. **Check the results** against the database: 100 minus discarded items saved, each with the expected grade, answers and photo count; no duplicates; no orphan photo files. Then as the merchant viewer, find ten named items (by SKU, order number, date and grade) and record the time to reach each; export CSV and compare row count.
4. **Fix** what fails or is clearly slow, within the screens and libraries, keeping access rules unchanged. Add a test for each bug fixed in a library. Re-run until a full pass is clean. List anything you chose not to fix, with the reason.
5. **Protocol for the real test** (`docs/bench-test-protocol.md`, one page to print plus a tally sheet): what to prepare (tablet, scanner, 100 garments in the mix above, a loaded catalog), how to run it, what to write down per garment (found or not, grade given versus grade expected by a second person, seconds, any problem), the pass criteria, and how to send the result back.

## Done when

- One complete, clean pass of 100 with the report of timings; `T21` data and its photo files removed; database counts and `./storage` equal to the start.
- `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm build` pass.

## Report

Under 500 words: pass or fail, the timing table, bugs found and fixed, what was left, files changed, what a browser rehearsal cannot show (real camera, real scanner, glare, gloves, Wi-Fi at the bench).
