# Action plan: merchant admins and companies

## Goal

Today only the platform admin can create merchants, upload catalogs, set actions and create users. The owner wants a store's own manager to do that for their store: a **merchant admin** who manages one company with several merchants (branches) and "can do whatever it wants" inside that company. The platform admin role stays as it is and sits above all companies.

Decided with the owner:

- Merchant admins are created by the platform admin. There is no public sign-up.
- A merchant admin creates their own merchants (branches).
- A merchant admin may also change the tier of their merchants and create operator users.

## Model

A new **Company** groups merchants. Every merchant belongs to exactly one company.

| Role | Belongs to | Can do |
|---|---|---|
| `ADMIN` (platform admin) | nothing | Everything, in every company. Creates companies and their first merchant admin. |
| `MERCHANT_ADMIN` (new) | one company | Inside that company: create and edit merchants (name, tier, action per grade), upload catalogs, see products, create users (merchant admins, operators and merchant viewers of that company), see items and exports, see usage, and use the scan screens. |
| `OPERATOR` | optionally one company | Scan and check. Without a company (created by the platform admin): any merchant, as today. With a company (created by a merchant admin): only that company's merchants. |
| `MERCHANT` (viewer) | one merchant | See that merchant's saved items and export, as today. |

Nobody but a platform admin can create a platform admin or a company, or see another company's data. A merchant admin cannot move a merchant or a user to another company.

## Schema change (one migration)

- New table `Company`: id, name (unique), timestamps.
- `Merchant.companyId`, required. Existing merchants each get a company of the same name. Merchant names become unique per company instead of globally.
- `Role` gains `MERCHANT_ADMIN`.
- `User.companyId`, optional: required for `MERCHANT_ADMIN`, optional for `OPERATOR`, empty for `ADMIN` and `MERCHANT`.

## Access rules in one place

All access decisions move into `src/lib/access.ts`; pages, actions and libraries ask it and never compare roles and ids themselves.

```ts
// src/lib/access.ts
type Actor = { id: string; role: Role; merchantId: string | null; companyId: string | null };
function merchantScope(actor: Actor): Prisma.MerchantWhereInput;          // which merchants the actor may see or work on
function listAccessibleMerchants(actor: Actor): Promise<{ id: string; name: string; companyId: string; companyName: string }[]>;
function canAccessMerchant(actor: Actor, merchantId: string): Promise<boolean>;   // see items of it, scan for it
function canManageMerchant(actor: Actor, merchantId: string): Promise<boolean>;   // edit, catalog, users: ADMIN, or MERCHANT_ADMIN of its company
function canManageCompany(actor: Actor, companyId: string): boolean;              // ADMIN, or MERCHANT_ADMIN of that company
function userScope(actor: Actor): Prisma.UserWhereInput;                          // which users a manager may list
function assignableRoles(actor: Actor): Role[];                                   // ADMIN: all four; MERCHANT_ADMIN: MERCHANT_ADMIN, OPERATOR, MERCHANT
```

| Actor | `merchantScope` | `userScope` |
|---|---|---|
| `ADMIN` | all | all |
| `MERCHANT_ADMIN` | merchants of own company | users whose company is own, or whose merchant is in own company |
| `OPERATOR` with company | merchants of that company | none |
| `OPERATOR` without company | all | none |
| `MERCHANT` | own merchant | none |

Library changes that follow from it:

- `SessionUser` and the auth setup carry `companyId`.
- `createUserAs(actor, input)` replaces direct use of `createUser` in the app: checks `assignableRoles`, forces the company for a merchant admin, and checks that a chosen merchant is manageable by the actor.
- `createMerchantAs`, `updateMerchantAs`, `importCatalogAs`: check `canManageCompany` or `canManageMerchant`.
- `lookupCode`: the "this code is in the catalog of X" hint lists only merchants the actor may access. Today it would reveal another company's merchant name.
- `createCheckedItem`, `createUnidentifiedItem`: refuse a merchant the operator may not access.
- `getUsage(month, actor)`: rows limited by `merchantScope`.
- The current-merchant cookie on the scan screen is honoured only for an accessible merchant.

## Screens

| Route | Change |
|---|---|
| `/admin/companies` (new) | Platform admin only: list companies with merchant and user counts, create a company. A company page shows its merchants and users and a form to create its merchant admin. |
| `/admin/merchants`, `/admin/merchants/[id]`, products, catalog upload, template | Open to merchant admins, limited to their company. The create form has a company picker for the platform admin and no picker for a merchant admin. A merchant outside the actor's reach is a 404. |
| `/admin/users` | Open to merchant admins: lists users in `userScope`; the role choices come from `assignableRoles`; merchant and company pickers are limited to what the actor manages. |
| `/admin/usage` and its CSV | Open to merchant admins, limited to their merchants. |
| Admin top bar | Shows Companies only to the platform admin, and the company name to a merchant admin. |
| `/scan/**` | Open to merchant admins. Merchant selector limited to accessible merchants; a product of an inaccessible merchant is a 404 on the check screen. |
| `/items/**` | Open to merchant admins, with the merchant picker limited to their merchants. |
| Login | A merchant admin lands on `/admin/merchants`. |

## Work packages

| Package | Scope | Model | Runs |
|---|---|---|---|
| 15 | Migration, `access.ts`, session and auth, the `...As` library functions, scoped lookup, items and usage, tests | Sonnet | First, alone |
| 16a | Admin area: companies, merchants, catalog, users, usage, top bar | Sonnet | After 15, in parallel with 16b |
| 16b | Scan and items areas: roles, scoped selectors and pickers, access checks | Sonnet | After 15, in parallel with 16a |
| 17 | Isolation testing between companies in a real browser and over HTTP, fixes, README | Sonnet | Last |

## Verification

Two companies, A and B, each with a merchant admin, two merchants, an operator created by the merchant admin, and a viewer; plus the platform admin and a platform operator.

1. The platform admin creates a company and its merchant admin; that user signs in and lands on Merchants, seeing none of the other company.
2. Merchant admin A creates a merchant, changes its tier and actions, uploads a catalog, and sees its products. A merchant with the same name can exist in company B.
3. Merchant admin A creates an operator, a viewer for one of their merchants, and a second merchant admin; each can sign in. They cannot create a platform admin, nor a user in company B, by any form or direct request.
4. Operator of A sees only A's merchants in the scan selector, can scan and save an item for A, and gets a 404 for a product of B. A code that exists only in B's catalog shows plain "not found", with no hint. The platform operator still sees every merchant.
5. Merchant admin A sees A's items, exports and usage, and none of B's, including by typing B's merchant, item, product, user or photo ids into any address or form.
6. Every page, action and download that takes an id is tried by merchant admin A with B's ids: all refused.
7. The platform admin sees and can do everything as before; existing data (the Demo Merchant, its products, the existing users and items) still works, now under a company named after the merchant.
8. `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` and `pnpm build` pass.

## Not in this change

Public sign-up, email invitations, password reset, disabling or deleting users, and moving a merchant between companies. A merchant admin who must lose access is handled by the platform admin in the database for now.
