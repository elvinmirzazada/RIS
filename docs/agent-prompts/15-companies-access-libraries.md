# Package 15: companies migration, access rules and library changes

Model: Sonnet. Runs first in this change, alone. No UI beyond what is needed to keep the app compiling.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-merchant-admins-and-companies.md`, `prisma/schema.prisma`, the last migration under `prisma/migrations/`, `src/lib/auth.ts`, `src/lib/session.ts`, `src/lib/users.ts`, `src/lib/items.ts`, `src/lib/scan/lookup.ts`, `src/lib/scan/current-merchant.ts`, `src/lib/catalog/import.ts`, `src/lib/usage.ts`, `src/lib/photos/photos.ts`, `src/app/admin/merchants/actions.ts` and `prisma/seed.ts`.

The plan's model, schema change and `src/lib/access.ts` contract are binding: packages 16a and 16b are written against them.

## Tasks

1. Migration, exactly the plan's schema change. `prisma migrate dev` refuses to run without a terminal here; do what the previous migration did: write the SQL (start from `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`), then hand-edit it so existing data survives: add `Merchant.companyId` as nullable, insert one `Company` per existing merchant with the merchant's name (the merchant's own id is a fine company id), set `companyId`, then make it required and add the foreign key and the new unique index on `(companyId, name)` in place of the unique index on `name`. Apply with `prisma migrate deploy`, regenerate the client, and confirm `prisma migrate status` is clean and `migrate diff` against the live database is empty. Never reset the database: it holds data the user is using.
2. `src/lib/access.ts`: the contract from the plan, with the table of scopes. `merchantScope` for an actor with no possible access returns a filter that matches nothing, never an empty filter. `Actor` moves here; `src/lib/items.ts` and `src/lib/photos/photos.ts` re-export it so existing imports keep working.
3. Auth and session: add `companyId` as a Better Auth additional user field (not settable from client input) and to `SessionUser`; `homeFor(MERCHANT_ADMIN)` is `/admin/merchants`.
4. `src/lib/users.ts`:
   - Extend the schema rules: `MERCHANT_ADMIN` requires a company and no merchant; `OPERATOR` may have a company and no merchant; `MERCHANT` requires a merchant and no company; `ADMIN` neither. The company and merchant must exist.
   - `createUserAs(actor, input)`: the role must be in `assignableRoles(actor)`; for a `MERCHANT_ADMIN` actor the company of a new merchant admin or operator is forced to the actor's own, whatever was sent, and a merchant viewer's merchant must pass `canManageMerchant`. Returns the same result shape as `createUser`. Keep `createUser` for the seed and tests.
   - `listUsersFor(actor)`: users in `userScope(actor)`, newest first, with company and merchant names.
5. `src/lib/merchants.ts` (new; move the logic out of `src/app/admin/merchants/actions.ts`, leaving those actions as thin callers that still compile and behave as now for a platform admin):
   - `createMerchantAs(actor, { name, tier, companyId? })`: a platform admin must name a company; a merchant admin's company is forced to their own. Name unique within the company, with a readable error.
   - `updateMerchantAs(actor, merchantId, { name, tier, gradeActions })`: requires `canManageMerchant`; an unmanageable or missing merchant gives the same "Merchant not found" result.
   - `listMerchantsFor(actor)` with company name and the counts the list page shows; `getMerchantFor(actor, merchantId)` returning null when not manageable.
6. `src/lib/companies.ts` (new): `createCompany(actor, { name })` and `listCompanies(actor)` (platform admin only, with merchant and user counts), `getCompany(actor, companyId)` (platform admin, or the merchant admin of that company).
7. `src/lib/catalog/import.ts`: add `importCatalogAs(actor, merchantId, text)` that checks `canManageMerchant` and then calls `importCatalog`. `src/lib/catalog/search.ts` stays as it is; callers check access.
8. `src/lib/scan/lookup.ts`: `lookupCode` takes the actor (`{ actor, merchantId, code }`); it refuses a merchant the actor cannot access (result `none` with no hints), and `otherMerchants` is limited to `merchantScope(actor)`.
9. `src/lib/scan/current-merchant.ts`: `getCurrentMerchantId(actor)` honours the cookie only for an accessible merchant, and the single-merchant fallback counts only accessible merchants.
10. `src/lib/items.ts`: `createCheckedItem` and `createUnidentifiedItem` allow roles `OPERATOR`, `MERCHANT_ADMIN` and `ADMIN`, and refuse (as "Product not found." or "Merchant not found.") when the operator cannot access the merchant. `canChangeItem` stays: an admin, or the creator of the item.
11. `src/lib/usage.ts`: `getUsage(month, actor)` limited by `merchantScope(actor)`; totals over the visible rows only.
12. `src/lib/photos/photos.ts`: `readPhoto` also allows a `MERCHANT_ADMIN` whose company owns the item's merchant, for saved items.
13. `src/lib/merchant-items.ts` needs no change (callers pass a merchant id they have checked), but confirm that.
14. `prisma/seed.ts`: the demo merchant is created under a company "Demo Company" on a fresh database; the seed stays idempotent on the existing database.
15. Update every existing caller in `src/app/**` just enough to compile and keep today's behaviour for the existing roles (pass the session user as the actor). Do not add the new screens or open pages to the new role; packages 16a and 16b do that.
16. Tests:
    - `access.test.ts`: each row of the scope table; an actor with a missing company or merchant matches nothing; `canManageMerchant` across companies; `assignableRoles`.
    - Additions for users (each role rule; a merchant admin cannot create a platform admin, cannot place a user in another company even when sending its id, cannot create a viewer for another company's merchant), merchants (create forced into own company; same name in two companies allowed, duplicate inside one refused; update across companies refused), catalog import across companies refused, lookup (no hint for an inaccessible merchant; hint for an accessible one; platform operator sees all), items (company operator refused for another company's product), usage (scoped rows and totals), photos (merchant admin of the company reads a saved item's photo, of another company does not).
    - Existing tests must keep passing; adjust their setup for the required company with a small shared helper for creating a company and merchant.

## Done when

`pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test` pass, the migration is applied without data loss (state the before and after counts of merchants, products, users and items), and your report lists the exact exported names and signatures of everything new or changed, because the UI packages copy them.
