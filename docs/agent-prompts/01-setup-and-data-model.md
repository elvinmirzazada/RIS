# Package 1: project setup and data model

Model: Sonnet. Runs first, alone. Covers plan sections 1 and 2.

Read `docs/agent-prompts/00-conventions.md` and the plan before starting.

## Starting state

`/Users/elvin.mirzazada/repos/ris` holds only `docs/agent-prompts/`. It is not a git repository. Node 24, pnpm 12 and Docker are installed; there is no local MySQL client.

## Tasks

1. `git init` (no commits). Scaffold Next.js into the existing folder with pnpm: TypeScript, App Router, `src/` directory, Tailwind, ESLint, import alias `@/*`. The scaffolder refuses a non-empty folder, so scaffold into a temporary sibling folder inside the session scratchpad or move `docs/` aside and back; keep `docs/agent-prompts/` intact.
2. Install `prisma`, `@prisma/client` (and whatever driver adapter the installed Prisma version needs for MySQL), `better-auth`, `zod`, `csv-parse`; dev: `vitest`, `tsx`.
3. `docker-compose.yml`: one `mysql:8.4` service, named volume, health check, credentials and database name taken from `.env` by variable substitution (no literal values in the file). Check that the host port is free first; if 3306 is taken use 3307 and reflect that in `DATABASE_URL`. The database user needs the right to create databases, because Prisma migrate uses a shadow database.
4. `.env.example` with names and placeholder text only: `DATABASE_URL`, the MySQL variables used by compose, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`. Create a local `.env` with working development values; generate the auth secret and passwords with `openssl rand` written straight into the file, never echoed to the terminal. Confirm `.env` is in `.gitignore`.
5. `prisma/schema.prisma`, MySQL provider, with these models:
   - `Merchant`: id, name (unique), tier enum `CHECK | PREPARE | LIST_READY`, gradeActions `Json`, timestamps.
   - `User`, `Session`, `Account`, `Verification`: exactly the shape Better Auth requires for the installed version (generate with the Better Auth CLI or copy from its Prisma docs), plus on `User`: role enum `OPERATOR | MERCHANT | ADMIN` (default `OPERATOR`) and optional `merchantId` relation.
   - `Product`: id, merchantId, sku, ean (optional), title, size, colour, brand, material (all optional strings except sku and title), photoLinks `Json`, expectedParts `Json`, active (default true), timestamps. `@@unique([merchantId, sku])`, `@@index([merchantId, ean])`, `@@index([ean])`.
   - `Item`: id, merchantId, productId (optional, `onDelete: Restrict`), scannedAt, operatorId (User), grade enum `A | B | C | D | X` (optional until graded), status enum `IN_PROGRESS | SAVED`, note (optional text), orderNumber (optional). `@@index([merchantId, scannedAt])`.
   - `Answer`: id, itemId (cascade), checkName, result. `@@unique([itemId, checkName])`.
   - `Photo`: id, itemId (cascade), shotType, filePath, takenAt.
   Use string ids (cuid) unless Better Auth needs otherwise for its tables.
6. `src/lib/db.ts`: a single shared Prisma client, safe under Next.js hot reload.
7. `src/lib/grades.ts`: export the default grade-to-action map used when a merchant is created (A: restock, B: restock as B-grade or outlet, C: clean or repair, D: recycle or return to merchant, X: hold for merchant decision) and a zod schema for the map.
8. Create the first migration and apply it to the Docker database.
9. `prisma/seed.ts`: upsert one demo merchant (`Demo Merchant`, tier `CHECK`, default actions). Leave a clearly marked function stub `seedAdmin()` that package 2 fills in, because creating a user with a password needs the auth setup.
10. `vitest.config.ts` with the `@/*` alias and a trivial passing test so `pnpm test` works.
11. `package.json` scripts: `dev`, `build`, `lint`, `test` (`vitest run`), `db:up` (compose up, wait for healthy), `db:migrate`, `db:seed`, `db:studio`.
12. `README.md`: prerequisites and the five commands to get a running app from a fresh clone. No secret values.

## Done when

- `pnpm db:up && pnpm db:migrate && pnpm db:seed` works on a fresh volume and the demo merchant row exists.
- `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` and `pnpm build` pass.
- Your report gives the exact import path and export name of the Prisma client, the enum names, the host port, and how the Prisma client is generated (output path), so the next packages do not have to rediscover them.
