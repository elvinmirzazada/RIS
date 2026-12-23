# Package 2: logins, roles and user management

Model: Sonnet. Runs after package 1, alone. Covers plan section 3.

Read `docs/agent-prompts/00-conventions.md`, the plan, then `prisma/schema.prisma`, `src/lib/db.ts`, `prisma/seed.ts` and `package.json` as package 1 left them.

## Tasks

1. `src/lib/auth.ts`: Better Auth server instance with the Prisma adapter (MySQL), email and password enabled, public sign-up disabled, the Next.js cookie plugin if the installed version needs it for server actions. Declare `role` and `merchantId` as additional user fields that cannot be set from client input.
2. `src/lib/auth-client.ts`: the browser client, used only for sign-in and sign-out.
3. `src/app/api/auth/[...all]/route.ts`: the Better Auth handler.
4. `src/lib/users.ts`: `createUser({ email, name, role, merchantId, password })`, server only. Sign-up is disabled, so create the user and its credential account through Better Auth's server-side internals (password hashed with Better Auth's own hasher so sign-in works). Check the current docs for the supported way to do this. Enforce: role `MERCHANT` requires a merchantId; other roles must have none; email unique; password at least 12 characters.
5. `src/lib/session.ts`:
   - `getSession()`: current user with role and merchantId, or null.
   - `requireRole(...roles)`: redirects to `/login` when signed out, and to the user's own home when the role is not allowed. Returns the user.
   - `homeFor(role)`: `ADMIN` to `/admin/merchants`, `OPERATOR` to `/scan`, `MERCHANT` to `/items`.
6. Pages:
   - `src/app/login/page.tsx`: email and password form, error message on failure, redirect to `homeFor(role)` on success. A signed-in user who opens `/login` is redirected home.
   - `src/app/page.tsx`: redirects to home or `/login`.
   - `src/app/admin/layout.tsx`: `requireRole('ADMIN')`, a simple top bar with links Merchants, Users and a sign-out button showing the user's email.
   - `src/app/admin/merchants/page.tsx`: placeholder heading only (package 3 replaces it).
   - `src/app/scan/page.tsx` (`requireRole('OPERATOR')`) and `src/app/items/page.tsx` (`requireRole('MERCHANT')`): placeholder pages with a heading, one line saying the screen arrives in a later step, and sign-out.
   - `src/app/admin/users/page.tsx`: table of users (email, name, role, merchant, created) and a create form (email, name, role, merchant select shown for role Merchant, initial password). Server action in `src/app/admin/users/actions.ts`, guarded by `requireRole('ADMIN')`, calling `createUser`.
7. Fill in `seedAdmin()` in `prisma/seed.ts`: create the admin from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` if no user with that email exists; fail with a clear message when either variable is missing. Never log the password.
8. Tests in `src/lib/users.test.ts` (against the Docker database, cleaning up their own rows): a created user can sign in through the Better Auth server API with the right password and not with a wrong one; merchant role without merchantId is rejected; duplicate email is rejected.

## Done when

- After `pnpm db:seed`, the seeded admin can sign in at `/login` and reaches `/admin/merchants`.
- Verified with a running dev server and `curl` (cookie jar): signed-out requests to `/admin/users`, `/scan`, `/items` redirect to `/login`; an operator session is refused on `/admin/users` and `/items`; a merchant session is refused on `/admin/users` and `/scan`. Read the test credentials from the environment in your commands, never type the values inline.
- `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` and `pnpm build` pass.
- Your report gives the exact signatures of `requireRole`, `getSession`, `homeFor` and `createUser`.
