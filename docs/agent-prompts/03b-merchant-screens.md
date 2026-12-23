# Package 3b: merchant admin screens

Model: Sonnet. Runs after package 2, in parallel with package 3a. Covers plan section 4.

Read `docs/agent-prompts/00-conventions.md`, the plan, `prisma/schema.prisma`, `src/lib/session.ts`, `src/lib/grades.ts`, `src/app/admin/layout.tsx` and the existing `src/app/admin/users/` code. Follow the patterns of the users screen for forms, server actions and error display so the admin area looks like one app.

## Files you own

`src/app/admin/merchants/**`. Do not touch `src/lib/catalog/` or `samples/`; package 3a is writing them at the same time. Do not change the Prisma schema.

## Tasks

1. `src/app/admin/merchants/page.tsx` (replace the placeholder): table of merchants with name, tier, number of active products, number of users, created date; each row links to the merchant. Below it a create form: name (required, unique, trimmed, at most 120 characters) and tier. A new merchant gets the default grade-to-action map from `src/lib/grades.ts`.
2. `src/app/admin/merchants/[id]/page.tsx`: 
   - Header with name and tier, and a link "Products" to `/admin/merchants/[id]/products`.
   - Edit form: name, tier, and one text input per grade A, B, C, D, X for the action (required, at most 200 characters each). Show a saved confirmation.
   - A section with the heading "Catalog upload" containing only a marked placeholder element with `id="catalog-upload-slot"`; package 4 puts the upload form there.
   - Unknown id renders the Next.js not-found page.
3. `src/app/admin/merchants/actions.ts`: `createMerchant` and `updateMerchant` server actions, each guarded by `requireRole('ADMIN')`, zod-validated, returning typed results; a duplicate name gives a readable field error, not a crash.
4. Do not create `src/app/admin/merchants/[id]/products/`; package 4 owns it.

Check how the installed Next.js version passes route params to pages (they may be a Promise) and follow it.

## Done when

- With the dev server running and signed in as the seeded admin (use `curl` with a cookie jar, or drive the server actions through the pages): creating a merchant shows it in the list; editing tier and actions persists after reload; a duplicate name shows an error; an operator session is refused on both pages.
- `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` and `pnpm build` pass. If a failure comes from files under `src/lib/catalog/` that package 3a is still writing, say so in the report and do not edit them.
