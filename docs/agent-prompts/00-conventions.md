# Shared rules for every work package

You are building step 1 (Foundation) of a returns inspection system: an operator scans a returned garment, compares it with the merchant's catalog product, grades it, and the merchant sees a report. The work is done in roadmap steps. Step 1 (packages 1 to 4, finished) delivered logins, the data model, catalog CSV import and a product list. Step 2 (packages 5 to 7) delivers barcode scan, text search, the side-by-side check screen and the checklist; its plan is `docs/plan-step-2-scan-and-match.md`. Package 8 added camera barcode scanning to the scan screen. Step 3 (packages 9 to 11) delivers photo capture, grade rules and the saved, graded item; its plan is `docs/plan-step-3-photos-and-grading.md`. Step 4 (packages 12 to 14) delivers the merchant dashboard (item list, item detail, CSV export) and the admin usage counts; its plan is `docs/plan-step-4-merchant-dashboard.md`. A further change (packages 15 to 17) adds companies and the merchant admin role, with all access rules in `src/lib/access.ts`; its plan is `docs/plan-merchant-admins-and-companies.md`. Build only what your package and its step's plan describe; anything the plan lists as left for a later step is not your job.

Read the plan of your step first. Your package file tells you which part is yours.

## Stack (decided, do not change)

- One Next.js app, TypeScript, App Router, `src/` directory, Tailwind, ESLint, pnpm.
- MySQL 8 in Docker, Prisma ORM.
- Better Auth, email and password, sign-up disabled. Users and sessions in MySQL.
- zod for validation, `csv-parse` for CSV, Vitest for tests.

Setup details of Next.js, Prisma and Better Auth change between versions. Check what is installed in `package.json` and read the current official docs for that version before writing config or using an API you are not sure of. Do not rely on memory for config file names, generator options or auth options.

## Rules

- Work only in `/Users/elvin.mirzazada/repos/ris`. Touch only the files your package owns, plus small, necessary edits elsewhere that you list in your report.
- Secrets: never write a secret value into code, commands, comments, `.env.example`, the README or your report. Code reads secrets from environment variables. Real values live only in `.env`, which is git-ignored. Do not print `.env`.
- Git: do not commit, push or create branches.
- Every protected page, route handler and server action checks the role on the server with `requireRole` from `src/lib/session.ts`. Hiding a link is not access control.
- Server actions validate their input with zod and return a typed result (`{ ok: true, ... } | { ok: false, error }`); they do not throw for expected user errors.
- UI: plain, readable Tailwind. Tables, forms, clear error messages. No component library, no animation, no dark mode work. British spelling `colour` in the data model and UI.
- Keep it small: no abstractions for later steps, no extra features, no comments that restate the code.
- Before you finish, run `pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test` (once tests exist), and fix what you broke.

## Report when done

End with a short report: what you built (file paths), anything that differs from the plan and why, commands you ran with their pass or fail result, and anything the next package needs to know (exact export names, env variables, ports). State failures plainly; do not claim a check passed if you did not run it.
