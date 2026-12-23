# Action plan: MVP step 3, Photos and grading (week 5)

## Goal

Roadmap exit test: *after week 5 a graded item is saved*. After the checklist, the operator takes the fixed photos, sees the grade the rules give and the merchant's action for that grade, and saves the item. An unidentified garment gets photos and grade X. The merchant dashboard that shows these items is step 4.

## What exists from steps 1 and 2

- Scan, check and unidentified screens; a checklist save creates an `Item` with status `IN_PROGRESS`, no grade, and its `Answer` rows.
- `src/lib/checklist.ts` with the check names and answer values the grade rules read.
- `Merchant.gradeActions`: the action text per grade.
- Tables `Photo` and `Item.grade` exist but are unused.

## Decisions

| Topic | Decision | Reason |
|---|---|---|
| Taking a photo | A file input with `capture="environment"` per shot: on a tablet or phone it opens the native camera; on a laptop it opens a file picker. | The native camera app focuses and exposes better than an in-page video, needs no HTTPS setup, and is one line of markup. |
| Shots | `tag_label`, `front`, `back`, and `flaw`. For a matched garment the first three are required and `flaw` is required when a flaw was ticked. For an unidentified garment `front` and `back` are required, the others optional. | Roadmap: "tag and label, front, back, flaw close-up when a defect was ticked". |
| Upload | A route handler, not a server action; up to 15 MB per file. | Camera photos exceed the server action body limit. |
| Processing | On the server with `sharp`: rotate by EXIF, strip all metadata (location), resize to at most 1600 px on the long edge, save as JPEG. | "Images resized on upload"; photos must not leak where they were taken. |
| Storage | Behind a small interface with one driver for now: local disk under `PHOTO_STORAGE_DIR` (default `./storage`, git-ignored). | Hosting is not chosen yet. The EU object storage driver is added with the hosting decision, without touching callers. |
| Serving | Through an authenticated route, never a public URL: the item's operator, any admin, and (for step 4) users of the item's merchant. | Photos are merchant data. |
| Retake | A new photo for a shot replaces the old one and deletes its file. | One photo per shot. |
| Grade | Computed from the answers by fixed rules in `src/lib/grading.ts`; the operator cannot override it. | Roadmap: "grade from fixed rules". Merchant-requested changes are recorded in the pilot, not edited here. |
| What is stored at save | The grade, the action text as it was at that moment, and the save time; status becomes `SAVED`. | The merchant may change their action map later; old items keep what was actually instructed. |
| Abandoned items | The operator can discard their own in-progress item (item, answers, photos and files). | Otherwise wrong scans pile up in "In progress". |

## Grade rules (first version)

The worst matching rule wins, in the order X, D, C, B, A.

| Grade | When |
|---|---|
| X | No product (unidentified), or `style_match` = no, or `colour_match` = no, or `size_match` = no |
| D | `condition` = not_sellable |
| C | `condition` = needs_cleaning_or_repair, or any `part:*` = missing, or `care_label` = missing, or `brand_label` = missing |
| B | `condition` = minor_flaw, or `tags` = removed, or `worn` = yes, or `size_match` = no_label |
| A | None of the above |

The rules return the grade and the reasons (for example "Hang tags removed"), which the result screen and later the merchant report show. These are business rules to confirm after the 100-garment test.

## Schema change (one migration)

- `Photo`: unique on `(itemId, shotType)`.
- `Item`: add `gradeAction` (text, optional) and `savedAt` (optional).

## Flow and screens

| Route | What it does |
|---|---|
| Checklist save, unidentified save | Now continue to the photos screen instead of the summary. |
| `/scan/items/[id]/photos` | One tile per shot with its name, whether it is required, a large capture button, and after upload the thumbnail with "Retake". "Continue" is enabled when the required shots exist. "Discard item" with a confirmation. |
| `/scan/items/[id]/result` | The grade in large type, the reasons, the merchant's action for that grade, the photo thumbnails, and "Save and scan next". Saving finalises the item and returns to Scan with the input focused. |
| `/scan/items/[id]` | For an in-progress item, forwards to the right next screen (photos or result), so "In progress" on the Scan page resumes work. For a saved item, a read-only summary with grade, action, answers and photos. |
| `/photos/[photoId]` | Serves the image after the access check. |

## Library contracts

Fixed here so the agents can work in parallel.

```ts
// src/lib/grading.ts (pure)
function gradeItem(input: { hasProduct: boolean; answers: { checkName: string; result: string }[] }): { grade: Grade; reasons: string[] };

// src/lib/photos/shots.ts (pure)
const SHOT_TYPES: { value: "tag_label" | "front" | "back" | "flaw"; label: string; hint: string }[];
function requiredShots(input: { hasProduct: boolean; answers: { checkName: string; result: string }[] }): string[];

// src/lib/photos/storage.ts
interface PhotoStorage { put(key: string, data: Buffer): Promise<void>; get(key: string): Promise<Buffer | null>; delete(key: string): Promise<void> }
function getPhotoStorage(): PhotoStorage;

// src/lib/photos/photos.ts
type Actor = { id: string; role: Role; merchantId: string | null };
function savePhoto(input: { itemId: string; actor: Actor; shotType: string; data: Buffer }): Promise<{ ok: true; photoId: string } | { ok: false; error: string }>;
function readPhoto(input: { photoId: string; actor: Actor }): Promise<{ data: Buffer; contentType: "image/jpeg" } | null>;   // null when missing or not allowed

// src/lib/items.ts (additions)
function getItemProgress(input: { itemId: string; actor: Actor }): Promise<ItemProgress | null>;
//   ItemProgress = { item: ItemDetails; photos: { id: string; shotType: string }[]; requiredShots: string[]; missingShots: string[];
//                    grade: Grade; reasons: string[]; action: string }      null when missing or not allowed to edit
function finalizeItem(input: { itemId: string; actor: Actor }): Promise<{ ok: true; grade: Grade; action: string } | { ok: false; error: string; missingShots?: string[] }>;
function discardItem(input: { itemId: string; actor: Actor }): Promise<{ ok: true } | { ok: false; error: string }>;
```

Who may change an item (photos, finalise, discard): the operator who created it, or an admin, and only while it is `IN_PROGRESS`.

## Work packages

| Package | Scope | Model | Runs |
|---|---|---|---|
| 9 | Migration; grading, shots, storage, photo and item libraries, with tests | Sonnet | First, alone |
| 10a | Photos screen, upload route, photo serving route | Sonnet | After 9, in parallel with 10b |
| 10b | Result screen, finalise and discard actions, item page as resume and saved summary, redirects from the check and unidentified saves | Sonnet | After 9, in parallel with 10a |
| 11 | End-to-end verification in a real browser, fixes, README | Sonnet | Last |

Prompts are in `docs/agent-prompts/`.

## Verification

1. Scan a product, answer the checklist with no flaws, save: the photos screen opens with three required shots and "Continue" disabled.
2. Add the three photos: thumbnails appear, "Continue" enables. Retake one: the old file is gone from storage.
3. Result shows grade A, the merchant's action for A, and the photos. "Save and scan next" returns to Scan; the item is `SAVED` with grade, action text and save time, and is no longer under "In progress".
4. Repeat with a minor flaw ticked: a fourth required shot appears; the grade is B with the reason shown.
5. One garment per rule row gives X, D, C and B as the table says.
6. Unidentified: note, then photos (front and back required), result shows X; saved.
7. Leave an item at the photos screen, go back to Scan: it is under "In progress" and opens at the photos screen; with all photos present it opens at the result screen. Discard removes the item, its answers, its photo rows and its files.
8. A stored photo is at most 1600 px, is a JPEG, and has no EXIF data; an upload that is not an image, or is over 15 MB, is refused with a message.
9. Access: another operator cannot upload to, view, finalise or discard the item, and cannot fetch its photos; a merchant user of another merchant cannot fetch them; a saved item cannot be changed.
10. `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` and `pnpm build` pass.

## Left for step 4

The merchant's item list, item detail and CSV export, and the admin usage counts.
