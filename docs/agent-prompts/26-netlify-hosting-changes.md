# Package 26: host on Netlify instead of Vercel

Read `00-conventions.md`, `AGENTS.md`, `docs/agent-prompts/24-vercel-hosting-changes.md` (the same rules from the owner apply in full) and `docs/deploy-vercel.md` first. Package 24 prepared the app for Vercel; the owner has now chosen **Netlify** for the web app. Database (TiDB Cloud Starter) and photos (Cloudflare R2) stay as decided. It is a personal trial on the free plan.

Read Netlify's current documentation for every fact (Next.js on Netlify and its adapter, supported Next.js versions and features, functions limits, environment variables and their scopes, request headers, the free plan). Cite the pages. Mark anything you could not confirm as "unconfirmed" rather than guessing.

## Rules from the owner

- No secrets in code, files, commit messages, output or chat; names only; `.env.example` with empty values.
- Do not run login, billing or account-creation steps (no `netlify login`, `netlify link`, `netlify deploy`, no cloud consoles).
- Do not delete or overwrite existing data. Do not change application features. Do not commit or push (the repository is now committed and pushed to the owner's GitHub; leave your changes uncommitted for review).

## Work

1. **Find everything tied to Vercel** (`grep -ri vercel` over the source, config, scripts and docs) and make each work on Netlify: the `VERCEL` checks in `src/lib/db-url.ts`, `src/lib/env.ts`, the instrumentation files, `next.config.ts` and anywhere else become one helper that recognises a serverless host (Vercel or Netlify, using the variables Netlify really sets at build time and at run time; confirm them in the docs and by experiment). Keep Vercel and the Docker image working.
2. **Netlify configuration**: `netlify.toml` with the build command, Node version, pnpm, and whatever the Next.js adapter needs for this Next.js version (16.5, App Router, `src/proxy.ts`, route handlers that stream, server actions, `sharp`, the Prisma client generated at build with its wasm, the zxing wasm in `public/`, the sample CSV read from disk by the template route). Choose the functions region closest to an EU database if the free plan allows it, and say how.
3. **Limits**: confirm Netlify's request and response body limits and function time limit on the free plan, and check each against the app: photo upload (browser already shrinks to under 4 MB), catalog CSV upload (4 MB), server action body limit, the streamed CSV export of up to 50,000 rows, the photo route (reads from R2 and returns the image), sign-in. Change limits or behaviour only where Netlify requires it; if the time limit makes a large export impossible, cap or page it honestly with a clear message rather than letting it fail.
4. **Request details**: how the client IP reaches the app on Netlify (for the sign-in rate limit) and how the public origin is determined (`BETTER_AUTH_URL`, trusted origins, deploy previews and branch deploys which get other addresses: document that sign-in works only on the production address unless added). The nonce CSP from `src/proxy.ts` must reach the browser unchanged.
5. **Prove the build**: in a clean copy of the repository in the scratchpad (no `node_modules`, `.next`, `.env*`, `storage`, `backups`), run the Netlify build locally with the Netlify CLI in offline mode if it supports it without logging in (through `pnpm dlx`, not a global install), or otherwise the adapter's own build, and inspect the output: the server function contains sharp, the Prisma client and wasm and the CSV; the proxy is deployed as the adapter expects. If the CLI can serve the built site locally without an account, run it against a local TiDB container and MinIO (throwaway containers, own names and ports, removed at the end) and check `/api/health`, sign-in, one photo upload and the CSV export. Say exactly how far you got.
6. **Documents**: new `docs/deploy-netlify.md` modelled on `docs/deploy-vercel.md` (ordered checklist with exact pages and commands, every environment variable name and what value it takes, what to do when each step fails, redeploy, backup, rollback). The owner already has `.env.hosted` in the repository root (git-ignored) holding `DATABASE_URL`, the `S3_*` variables, `PHOTO_STORAGE`, `SEED_ADMIN_*`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `BACKUP_DB_MODE`; do not read or print its values. Add a script `scripts/hosted-env-export.ts` (`pnpm hosted:env`) that reads `.env.hosted` and writes `.env.netlify` (git-ignored, mode 600) containing only the variables the hosted app needs, in the format Netlify's "Import from a .env file" accepts, refusing with the missing names if any required one is empty, and printing names only. Update `README.md` (hosting section: Netlify first, Vercel as the alternative, free-plan limits with sources), `.env.example`, `docs/go-live-checklist.md` and the comment lines in `.env.hosted` that mention Vercel (comments only, no values).

## Verify

`pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm build` pass; the owner's dev server on port 3000 was never stopped and still answers; data counts unchanged (3 companies, 4 merchants, 66 products, 10 users, 71 items, 219 photos); your containers, the clean copy and scratch files are removed.

## Report

Under 500 words: what changed and why Netlify needs it, the confirmed limits with their pages, how far the local Netlify build and run got, what remains unconfirmed until the real deployment, files changed.
