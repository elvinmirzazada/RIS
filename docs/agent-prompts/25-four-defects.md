# Package 25: four defects from the guides review

Read `00-conventions.md`, `AGENTS.md`, `docs/plan-merchant-admins-and-companies.md`, `docs/design-system.md` and `src/lib/access.ts` first. Use the existing components in `src/components/ui/`.

## 1. Two menu tabs highlighted

In the scan area "Scan" stays highlighted on `/scan/saved` and `/scan/unidentified` because the shell matches by path prefix. Exactly one entry is highlighted on every page of every area: the most specific match wins (`/scan/check/...` and `/scan/items/...` still highlight "Scan"; `/admin/merchants/[id]/products` highlights "Merchants"). Fix it in the shell, not per layout. Set `aria-current="page"` on that one entry.

## 2. Stale "Answer needed" marks

After a refused checklist save, the mark stays on a question the operator has since answered. Clear a question's mark as soon as it gets an answer; keep the summary error until the next submit; the count "n of m answered" stays right. Do not change field names or the action.

## 3. Managing users after creation

Today a user can only be created. Add, on the users screen, for each user the actor may manage:

- **Disable / enable.** A disabled user cannot sign in, and every existing session stops working at once. Their items, photos and history stay, and their name still shows on what they saved. The list shows the state, and sign-in gives the same message as a wrong password.
- **Reset password.** The admin types a new password (same rules as creation, minimum 12 characters); all of that user's sessions end. No email is sent. The new password is never shown again or logged.
- **Delete.** Only for a user who has saved or started no items; otherwise the screen says to disable instead. Confirmation required.

Rules, in `src/lib/access.ts` and enforced in the library functions, not only in the screen:

- the platform admin manages everyone; a merchant admin manages the users in `userScope` (own company's users and viewers of its merchants), never a platform admin, never someone outside the company;
- nobody can disable, delete or demote themselves, and the last enabled platform admin cannot be disabled or deleted;
- a foreign or missing user gives the same "not found".

Read the installed Better Auth version's documentation for the right way to block sign-in, revoke sessions and set a password (its admin plugin or its internal API; do not write password hashes by hand in a different format). If a schema change is needed, hand-write the migration from `prisma migrate diff` as the conventions say, additive only, and apply it with `prisma migrate deploy`; it must also work on TiDB (see `docs/deploy-vercel.md`).

Tests: each rule above, including cross-company refusal, session revocation, sign-in refused when disabled and allowed again when enabled, old password refused and new one accepted after a reset.

## 4. Seed data that cannot be removed

The seed creates a company and merchant "Demo Merchant" that the app cannot remove.

- The seed creates only the admin user unless `SEED_DEMO_MERCHANT=true`; update `.env.example`, the README and the deployment guides. The owner's existing local data is not touched.
- The platform admin can delete a merchant that has no items (its products go with it) and a company that has no merchants and no users, each with a confirmation that names what will be deleted. With items present the screen explains why not. Merchant admins cannot delete. Library functions with tests.

## Guides

Update `docs/guides/platform-admin-guide.md`, the merchant admin section of `docs/guides/merchant-guide.md` and `docs/go-live-checklist.md` where they say these things are impossible; replace the affected screenshots in `docs/guides/images/` (demo users only, no passwords, the owner's email masked).

## Verify

Headless Chrome on the owner's dev server with throwaway users, a throwaway company and merchant (prefix `T25`, removed at the end with `pnpm test:clean T25` and checked): every action above as platform admin and as a merchant admin, the refusals, the two visual fixes at phone, tablet and desktop width. Never disable, delete or reset the owner's users or the demo users. `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm build` pass; data counts as at the start.

## Report

Under 400 words: what was built per defect, how sign-in is blocked and sessions revoked, each check with its result, files changed, what was not checked.
