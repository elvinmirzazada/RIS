# Package 4: catalog upload form, product list and wrap-up

Model: Sonnet. Runs last, after packages 3a and 3b. Covers the UI half of plan sections 5 and 6 and the verification list.

Read `docs/agent-prompts/00-conventions.md`, the plan, then `src/lib/catalog/*.ts` (use `importCatalog` and `searchProducts` as they are; do not reimplement them), `src/app/admin/merchants/**` and `src/app/admin/users/**` for the existing patterns.

## Tasks

1. Catalog upload on `src/app/admin/merchants/[id]/page.tsx`, replacing the `catalog-upload-slot` placeholder:
   - A client component `catalog-upload.tsx` with a file input accepting `.csv`, a submit button with a pending state, and the result: on success "added N, updated N, deactivated N, total N" with a link to the product list; on failure a table of errors (row, column, message).
   - Server action `uploadCatalog` in `src/app/admin/merchants/[id]/catalog-actions.ts`: `requireRole('ADMIN')`, rejects a missing file, a file over 5 MB and a non-CSV name with clear messages, reads the file as UTF-8 text, calls `importCatalog`. Raise the server action body size limit in the Next.js config to fit a 5 MB file; check the option name for the installed version.
   - A link to download the template, served from `samples/catalog-example.csv` (copy it to `public/` or serve it through a small route handler; keep one source of truth).
2. Product list `src/app/admin/merchants/[id]/products/page.tsx`: server-rendered, `requireRole('ADMIN')`. Search box (GET form, `q` in the URL), table with a small thumbnail of the first photo link, SKU, EAN, title, size, colour, brand, an "inactive" badge when `active` is false, and previous and next paging with "showing X to Y of N", 50 per page, using `searchProducts`. Use a plain `img` tag with lazy loading for thumbnails so no remote image host needs configuring; silence the lint rule for that line only. Empty states for "no products yet" (with a link back to upload) and "no match".
3. Update `README.md` with a short "Loading a catalog" section and the CSV column rules.
4. Run the full verification list from the plan against a running dev server, signed in through `curl` with a cookie jar or by calling the same code paths, with credentials read from the environment and never typed inline:
   - upload `samples/catalog-example.csv`, products appear;
   - search by a SKU, an EAN and a title word;
   - upload a changed copy (one row edited, one removed) and see updated and inactive rows;
   - upload a file with a bad row and see row-numbered errors with the catalog unchanged;
   - operator and merchant sessions are refused on the admin pages and on the upload action.
   Put the temporary CSV variants in the session scratchpad, not in the repo.

## Done when

`pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` and `pnpm build` pass, and your report lists each verification step with its actual result. Report anything in earlier packages that you had to change, with the reason.
