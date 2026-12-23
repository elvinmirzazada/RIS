# Package 16a: admin area for platform admins and merchant admins

Model: Sonnet. Runs after package 15, in parallel with package 16b.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-merchant-admins-and-companies.md`, `src/lib/access.ts`, `src/lib/merchants.ts`, `src/lib/companies.ts`, `src/lib/users.ts`, `src/lib/usage.ts`, `src/lib/catalog/import.ts`, `src/lib/session.ts`, and all of `src/app/admin/**` as it is now. Read `node_modules/next/dist/docs/` for anything you change in pages, route handlers or server actions.

## Files you own

`src/app/admin/**`. Package 16b owns `src/app/scan/**` and `src/app/items/**`; do not touch them or the libraries (if a library function is missing something you need, say so in your report and work around it in your own files).

## Rule for this package

Every page, action and route in the admin area asks the access library, with the session user as the actor, and takes no company, merchant or user id on trust. A merchant, company or user outside the actor's reach behaves exactly like one that does not exist (404 for pages and downloads, the "not found" result for actions). The role alone is never the check for data: `requireRole("ADMIN", "MERCHANT_ADMIN")` opens the door, the access library decides what is inside.

## Tasks

1. Top bar (`layout.tsx`): `requireRole("ADMIN", "MERCHANT_ADMIN")`. Platform admin: Companies, Merchants, Users, Usage, Scan. Merchant admin: Merchants, Users, Usage, Items, Scan, with the company name shown beside the app name.
2. `src/app/admin/companies/` (new), platform admin only (a merchant admin is sent to their home): list with name, merchant count, user count and created date, and a create form; `companies/[id]/page.tsx` with the company's merchants (links), its users, and a form to create a merchant admin for it (email, name, initial password) through `createUserAs`.
3. Merchants list and create: `listMerchantsFor`; a Company column for the platform admin only; the create form has a company picker for the platform admin and none for a merchant admin; `createMerchantAs`.
4. Merchant detail, edit, catalog upload, product list, template download: `getMerchantFor` (null gives `notFound()`), `updateMerchantAs`, `importCatalogAs`; the product list and the template route check `canManageMerchant` (the template route may stay open to both roles since it is the same sample for everyone).
5. Users: `listUsersFor`; columns email, name, role in plain words (Platform admin, Merchant admin, Operator, Merchant viewer), company, merchant, created. The create form offers only `assignableRoles(actor)`; a company picker appears for the platform admin when the role is merchant admin or operator (optional for operator, with the meaning explained in one line: no company means the operator works for every merchant); a merchant picker limited to manageable merchants when the role is merchant viewer; `createUserAs`. A merchant admin sees a short line explaining what each role can do.
6. Usage page and CSV route: open to both roles; `getUsage(month, actor)`. The export route answers 401 signed out and 403 for other roles.
7. Wording: the screens say "merchant" for a branch and "company" for the group, in plain words.

## Done when

- Verified against a running server with throwaway data named with the prefix `T16a` (two companies, each with a merchant admin and two merchants with a small catalog): in a real browser, the platform admin creates a company and its merchant admin; that merchant admin signs in, lands on Merchants, creates a merchant, changes tier and actions, uploads a catalog, opens the product list, and creates an operator, a viewer and a second merchant admin, each of whom can sign in. Over plain HTTP with merchant admin A's session, every admin page, action and download is tried with company B's merchant, user and company ids and is refused, including: merchant detail, edit action, catalog upload action, product list, creating a viewer for B's merchant, creating a user with B's company id in the form, creating a platform admin by posting the role by hand, the companies pages, and the usage page and CSV (B's rows absent).
- The platform admin still sees and can do everything; an operator and a merchant viewer are still sent away from `/admin`.
- `pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test` pass. If a failure comes only from files that package 16b owns, report it and do not edit them. Do not run `pnpm build`; package 17 runs it.
- Delete the throwaway data you created. Report exactly how you exercised each point, with screenshot paths of the companies page, a merchant admin's Merchants page and Users form, and what you could not exercise.
