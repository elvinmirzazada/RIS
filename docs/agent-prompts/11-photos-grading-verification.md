# Package 11: end-to-end verification of step 3, fixes and README

Model: Sonnet. Runs last in step 3, alone.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-step-3-photos-and-grading.md`, then `src/lib/grading.ts`, `src/lib/photos/**`, `src/lib/items.ts`, `src/app/photos/**` and all of `src/app/scan/items/**`.

You did not write this code. Packages 10a and 10b were written in parallel by agents who never saw each other's work. Your job is to find what does not work when the pieces meet, fix it, and report honestly.

## Tasks

1. Review as a reader first. Look for: links between the photos, result and item pages that point to routes that do not exist or loop (photos to result to photos); the "Discard item" spot on the photos screen left empty (wire it to the discard action from 10b if so); thumbnails that stay stale after a retake; any page, action or route handler without a server-side role and ownership check; any place that takes an operator, user or merchant id from the request instead of the session; the upload route's origin check; a photo key or shot type from the request reaching the file system unvalidated; and inconsistent headings, buttons or grade colours between the screens.
2. Run the plan's verification list, steps 1 to 10, in a real browser. Package 8 established how: a scratchpad folder with `puppeteer-core` driving the installed Google Chrome headless with its own temporary profile; reuse that folder and its helpers if they are still in the scratchpad, otherwise recreate them. File inputs are filled with the upload helper of the browser driver, using photos generated with `sharp` (include one large photo with EXIF orientation and GPS data). Drive the whole flow through the screens as an operator: scan by typing a code, checklist, photos, result, save.
3. Extra checks:
   - Upload two shots at once; upload the same shot twice quickly; neither leaves an orphan file in storage or two rows for one shot.
   - Press "Save and scan next" twice quickly: one save, one `savedAt`.
   - A 20 MB file and a text file renamed to `.jpg` are each refused with a message the operator can act on, and leave nothing in storage.
   - Requesting `/photos/<id>` with path tricks in the id (`..%2F`, very long ids) answers 404.
   - After everything, the files under the storage folder match the `Photo` rows exactly: no orphans, no missing files.
   - Tablet viewports, landscape 1180 by 820 and portrait 820 by 1180: screenshots of the photos screen (empty and complete), the result screen for grades A, C and X, and the saved item page, into the scratchpad; name the paths in your report.
   - An admin can run the whole flow.
4. Fix what you find. Keep fixes small and inside step 3 files; a needed change in step 1 or step 2 code or the schema is described in the report and not made, unless it is a one-line bug.
5. `README.md`: a "Photos and grading" section: the shots and which are required, the grade rule table, that grade rules live in `src/lib/grading.ts`, where photos are stored locally and the `PHOTO_STORAGE_DIR` variable, that the storage folder must be backed up together with the database, and that photos are only served to signed-in users with access.
6. Final state: delete every throwaway user, merchant, product, item, answer and photo, and their files; empty the `Session` table; leave the Demo Merchant with its 12 products and its original grade actions, and leave the existing admin and operator users alone. Stop only a server and a browser you started.

## Done when

`pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` and `pnpm build` pass, and your report lists each verification step and extra check as ran and passed, ran and failed, or not run (with the reason), every fix you made (file and what changed), screenshot paths, and the final database counts (users, merchants, products, items, answers, photos, sessions) and the number of files left in the storage folder.
