# Package 9: migration, grading, photo and item libraries

Model: Sonnet. Runs first in step 3, alone. No UI.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-step-3-photos-and-grading.md`, `prisma/schema.prisma`, `src/lib/checklist.ts`, `src/lib/items.ts`, `src/lib/items.test.ts` and `src/lib/grades.ts`.

The plan's "Library contracts" section is binding: packages 10a and 10b are written against those names and shapes. Export exactly those. You may add fields or helpers, not rename or reshape.

## Files you own

`prisma/schema.prisma` and the new migration, `src/lib/grading.ts`, `src/lib/photos/**`, the additions to `src/lib/items.ts`, their tests, `.gitignore`, `.env.example`, and `package.json` for the `sharp` dependency.

## Tasks

1. Migration, exactly the plan's schema change: `Photo` unique on `(itemId, shotType)`; `Item.gradeAction` optional text; `Item.savedAt` optional. Apply it with `pnpm db:migrate` (give the migration a descriptive name non-interactively).
2. `src/lib/grading.ts`, pure: `gradeItem` implementing the plan's rule table, worst rule wins in the order X, D, C, B, A. Use the constants from `src/lib/checklist.ts` rather than repeating strings where they exist. `reasons` lists, in checklist order, a short operator-readable sentence for every rule that matched at the winning grade or worse-ranked none (that is: only the reasons that explain the final grade), for example "Hang tags removed", "Belt missing", "Size label does not match", "No catalog match". Grade A has an empty list. Unknown or missing answers must not crash: an item with a product and no answers at all cannot be graded; return X with the reason "Checklist not completed".
3. `src/lib/photos/shots.ts`, pure: `SHOT_TYPES` in the order tag_label, front, back, flaw, with operator-facing labels ("Tag and label", "Front", "Back", "Flaw close-up") and a one-line hint each (for example "Hang tag and the size and care labels, readable"). `requiredShots` per the plan's Shots decision; a flaw counts as ticked when the `flaws` answer exists and is not empty.
4. `src/lib/photos/storage.ts`: the `PhotoStorage` interface and a local disk driver rooted at `process.env.PHOTO_STORAGE_DIR`, default `./storage` resolved from the project root. Keys are relative paths; refuse any key that would resolve outside the root (absolute paths, `..`). `put` creates folders as needed and writes atomically (temporary file, then rename). `delete` of a missing key is not an error. `getPhotoStorage()` returns a shared instance. Add `storage/` to `.gitignore` and `PHOTO_STORAGE_DIR` (commented, optional) to `.env.example`.
5. `src/lib/photos/photos.ts`:
   - `savePhoto`: the actor must be allowed to change the item (see the plan: creator or admin, item `IN_PROGRESS`); the shot type must be one of `SHOT_TYPES`; the data at most 15 MB; decode with `sharp` and refuse anything it cannot read as an image with a clear message ("That file is not a photo."). Process: apply EXIF rotation, resize to fit within 1600 by 1600 without enlarging, encode JPEG quality 80, and make sure no metadata is written. Store under a key like `photos/<itemId>/<shotType>-<random>.jpg`, then upsert the `Photo` row for `(itemId, shotType)` and delete the replaced file. If the database write fails, remove the new file. Limit input pixels so a decompression bomb is refused.
   - `readPhoto`: allowed for an admin, the item's operator, and a merchant-role user whose `merchantId` is the item's merchant. Returns null when the photo, its file or the permission is missing; callers must not be able to tell which.
6. `src/lib/items.ts` additions, without changing the existing exports:
   - `getItemProgress`: null when the item does not exist or the actor may not change it (ignoring status here, so a saved item can still be read by its operator or an admin). `photos` in `SHOT_TYPES` order; `requiredShots` and `missingShots` from the shots library; `grade` and `reasons` from `gradeItem`; `action` from the merchant's `gradeActions` for that grade, falling back to `DEFAULT_GRADE_ACTIONS` when the stored map is malformed.
   - `finalizeItem`: actor allowed and item `IN_PROGRESS`, else a clear error; refuse with `missingShots` when required shots are missing; in one transaction set `grade`, `gradeAction`, `savedAt` and `status: SAVED`. Finalising twice must not change `savedAt`; the second call returns an error saying the item is already saved.
   - `discardItem`: actor allowed and item `IN_PROGRESS`; delete the photo files, then the item (answers and photo rows cascade). A file that is already gone is not an error.
   - Export the `Actor` type from one place and reuse it.
7. Tests:
   - `grading.test.ts`: one test per rule row and per condition inside a row; precedence (a not-sellable mismatch is X; missing part with minor flaw is C); reasons text and order; unidentified; no answers.
   - `photos/shots.test.ts`: required shots for no flaws, with flaws, and unidentified.
   - `photos/storage.test.ts`: against a temporary directory: put, get, delete, missing key, traversal refused.
   - `photos/photos.test.ts` (Docker database, temporary storage directory set through the environment before the storage instance is created): generate test images with `sharp` itself, including a large one with EXIF orientation and GPS tags; stored result is JPEG, within 1600 px, with no EXIF; retake replaces the row and removes the old file; non-image refused; other operator refused; saved item refused; read permissions for admin, owner, own-merchant user, other-merchant user and other operator.
   - `items.test.ts` additions: progress for a fresh item, with photos, grade and action; finalise refuses with missing shots, succeeds, stores grade, action and time, and cannot be repeated; discard removes rows and files; a second operator can do none of it.
   Tests must not write into the real `./storage` folder and must clean up their temporary folders, merchants and users. Never touch the Demo Merchant.

## Done when

`pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test` pass. Your report lists the exact exported names, types and values (shot type values and labels, error messages the UI will show), the migration name, and any deviation from the plan's contracts with the reason.
