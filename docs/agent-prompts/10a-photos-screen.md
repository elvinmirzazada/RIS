# Package 10a: photos screen, upload route, photo serving route

Model: Sonnet. Runs after package 9, in parallel with package 10b.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-step-3-photos-and-grading.md`, `src/lib/photos/**`, `src/lib/items.ts`, `src/lib/session.ts`, `src/app/scan/layout.tsx` and `src/app/scan/check/[productId]/` (for the look of the scan screens). Read `node_modules/next/dist/docs/` for route handlers, reading a multipart body in a route handler, and route params before writing.

## Files you own

`src/app/scan/items/[id]/photos/**` and `src/app/photos/[photoId]/route.ts`. Package 10b owns `src/app/scan/items/[id]/page.tsx`, `src/app/scan/items/[id]/result/**` and the redirect lines in the check and unidentified actions; do not touch them or the libraries.

## Tasks

1. `src/app/photos/[photoId]/route.ts`, GET: read the session with `getSession()` (no redirect in a route handler: answer 404 when signed out, not found or not allowed, so nothing is revealed), call `readPhoto`, and answer with the JPEG, `Content-Type: image/jpeg`, `Cache-Control: private, max-age=3600`, and `X-Content-Type-Options: nosniff`.
2. `src/app/scan/items/[id]/photos/upload/route.ts`, POST multipart with fields `shotType` and `file`: session required with role OPERATOR or ADMIN (401 JSON otherwise); reject a missing file and a file over 15 MB before reading it into memory where the request allows it; call `savePhoto` with the session user as the actor; answer JSON `{ ok: true, photoId }` or `{ ok: false, error }` with a fitting status. State-changing route handlers do not get the server action origin check for free: verify that the request's `Origin` header matches the app's own origin and refuse otherwise.
3. `src/app/scan/items/[id]/photos/page.tsx`: `requireRole("OPERATOR", "ADMIN")`; `getItemProgress` with the session user as actor; `notFound()` on null; if the item is already saved, redirect to `/scan/items/<id>`.
   - A header with the product title, SKU, size and colour (or "Unidentified garment").
   - One tile per entry of `SHOT_TYPES`, in order: its label, "Required" or "Optional" from `requiredShots`, its hint, and either a large "Take photo" button or the thumbnail (from `/photos/<photoId>`) with a "Retake" button. The button is a label over `<input type="file" accept="image/*" capture="environment">`, which opens the camera on a tablet or phone and a file picker on a laptop.
   - Choosing a file uploads it at once to the upload route (client component, `fetch` with `FormData`), with a per-tile busy state, and per-tile error text from the response; on success refresh the server data (`router.refresh()`), and make sure a retaken photo shows the new image, not a cached one. Two tiles may upload at the same time. Reset the input after each use so the same file can be chosen again.
   - A footer: "Continue" as a large primary link to `/scan/items/<id>/result`, rendered disabled with "N required photos missing" until `missingShots` is empty; "Back to scan" as a secondary link (the item stays in progress).
   - Do not build "Discard item" here; package 10b puts it on the result and item pages. Leave a clearly marked spot in the footer where a discard control can be added.
4. Tablet rules: tiles in a 2 by 2 grid in landscape and one column in portrait, targets at least 44px, plain Tailwind in the style of the check screen.

## Done when

- Verified against a running server with an operator session and a throwaway in-progress item (created through `createCheckedItem`), using real image files generated with `sharp` in a scratchpad script: the page lists the right required shots; an upload stores the photo and the tile shows it; a retake replaces it; a non-image is refused with the message shown; "Continue" enables only when required shots exist; `/photos/<id>` serves the JPEG to the owner and answers 404 to another operator, to a merchant user of another merchant and to a signed-out request; the upload route refuses a signed-out request, another operator, a merchant-role session, a wrong `Origin`, and an item that is already saved.
- `pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test` pass. If a failure comes only from files that package 10b owns, report it and do not edit them. Do not run `pnpm build`; package 11 runs it.
- Delete the throwaway users, items and photo files you created. Report exactly how you exercised each point and what you could not exercise.
