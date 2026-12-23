# Package 24: changes for hosting on Vercel

Read `00-conventions.md`, `AGENTS.md`, `docs/deployment.md` and `docs/runbook-backup-restore.md` first. For anything Next-specific read `node_modules/next/dist/docs/`; for Vercel, TiDB Cloud and Cloudflare R2 facts read their current documentation rather than relying on memory, and say in your report which pages you used.

## Decision already taken by the owner

A personal trial (not commercial) on free plans:

| Need | Service |
|---|---|
| Web app | Vercel, Hobby plan, deployed from a Git repository the owner prepares |
| Database | TiDB Cloud Starter (MySQL-compatible, TLS required) |
| Login | stays inside the app (Better Auth) |
| Photos | Cloudflare R2 through the existing S3 storage (`PHOTO_STORAGE=s3`) |

## Rules from the owner (they override anything else)

- Never write secrets (keys, tokens, passwords, connection strings) into code, files, commit messages or chat. Variable names only; values come from environment variables; `.env.example` keeps empty values.
- Do not run login, billing or account-creation steps (no `vercel login`, no `vercel link`, no deploy, no cloud consoles). You prepare; the owner does those by hand.
- Do not delete or overwrite existing data. Do not change application features.
- Do not commit; the owner prepares Git.

## Make only the changes hosting needs

1. **Photo upload size.** Vercel rejects request bodies above 4.5 MB and tablet photos are larger. In the photo tile, shrink the picture in the browser before sending (longest side 1600 px, JPEG, honouring EXIF orientation, target well under 4 MB, with a fallback that lowers quality or size again if still too big, and a clear message if the browser cannot decode the file). The server keeps doing its own processing and validation exactly as now; the field names and the upload route stay. Make the server-side size limit and its error message consistent with the new reality.
2. **Database on TiDB.** Find every incompatibility by running against TiDB itself: start a local single-node TiDB in Docker (throwaway container named `ris-tidb-check`, its own port, removed at the end), apply all migrations with `prisma migrate deploy`, run the whole test suite against it, and exercise the row locks (`SELECT ... FOR UPDATE` in `src/lib/items.ts` and `src/lib/photos/photos.ts`), the unique constraints, JSON columns, and the Better Auth rate-limit table. Fix what fails in a way that keeps MySQL 8 working too (tests must pass on both). Add TLS support for the connection as TiDB Cloud needs it, driven by the connection string or one documented variable.
3. **Connections on serverless.** Each Vercel function instance opens its own pool. Set a small pool, sensible timeouts and reuse across invocations, following current Prisma and Vercel guidance for the adapter in use; document the numbers.
4. **Build on Vercel.** The build must work from a clean clone with only `pnpm install` and `pnpm build`: Prisma client generated (it is git-ignored), the zxing wasm copied, sharp and the Prisma engine/adapter included in the function bundles, `output: "standalone"` not breaking Vercel (make it conditional if needed, keeping the Docker image working). Migrations are a separate documented command the owner runs from the laptop against the production database, never during the build. Prove the clean-clone build in a copy of the repository in the scratchpad (copy without `node_modules`, `.next`, `.env`, `storage`, `backups`).
5. **Things that assume a long-running server or a disk.** Find and fix or document each: the start-up environment check that exits the process, anything written to local disk at run time, rate-limit storage, the nonce CSP in `src/proxy.ts` on Vercel, `AUTH_TRUSTED_PROXIES` and how the client IP is read on Vercel, function duration for the CSV export of up to 50,000 rows and for the photo route, and the demo images under `public/demo` (git-ignored, so absent in production; `pnpm db:demo` must not be needed there, and say what happens if the owner runs it against production).
6. **Backup of the hosted setup.** `pnpm backup` and `pnpm restore` must work from the owner's laptop against TiDB Cloud and R2 without a locally installed `mysqldump` (for example by running the client from a Docker image, passing credentials through the environment only). Check that the dump taken from TiDB restores into TiDB (use the local container). Update the runbook.
7. **Documents.**
   - `.env.example`: every variable, empty values, one-line descriptions, grouped by where it is set (laptop, Vercel).
   - `docs/deploy-vercel.md`: the ordered checklist for the owner with exact commands and pages: prepare Git and push; create the TiDB Cloud Starter cluster (choose an EU region if offered) and where to copy the connection string from; create the R2 bucket (EU jurisdiction if offered) and an API token limited to that bucket; generate `BETTER_AUTH_SECRET` locally with a command that does not echo into shell history; import the repository in Vercel; every environment variable name to add in Vercel and what kind of value each takes; run the migration and seed the admin from the laptop using an env file that is git-ignored; open `/api/health`; first sign-in. Include what to do when each step fails.
   - `README.md`: a short section on how to redeploy, how to back up, and the limits of the free plans (Vercel Hobby: non-commercial, 4.5 MB request body, function duration; TiDB Cloud Starter: 5 GiB row storage and 50 million request units a month per instance; R2: 10 GB, 1 million write and 10 million read operations a month). Verify each number against the provider's current documentation and give the page.

## Verify

- `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` (on the local MySQL and, separately, on the local TiDB container) and `pnpm build` pass; the clean-clone build passes.
- In headless Chrome on the owner's dev server: upload a generated 8 MB, 4000 by 3000 JPEG and a portrait photo with EXIF rotation through the photo tile; the request body is under 4 MB, the stored photo is upright and at most 1600 px; retake still works. Remove any item you create.
- The owner's data is unchanged, the dev server was never stopped, your containers and scratch files are removed.

## Report

Under 500 words: each change and why hosting needs it, every TiDB incompatibility found and how it was handled, verification results, the documentation pages you relied on, files changed, and what can only be confirmed after the real deployment.
