# Package 19: production readiness

Read `00-conventions.md`, `docs/plan-step-5-test-and-go-live.md` and `AGENTS.md` first. Consult `node_modules/next/dist/docs/` for anything Next-specific (standalone output, headers, self-hosting).

## Goal

The app can be deployed to any container host as one image configured by environment variables, with photos in S3-compatible object storage, and it fails loudly at start when misconfigured.

## Build

1. **Environment check** (`src/lib/env.ts`): one zod schema for every variable the app reads; validated once at server start. In production it refuses to start when a required variable is missing, when `BETTER_AUTH_SECRET` is short or a known placeholder, or when `BETTER_AUTH_URL` is not https. Error messages name the variable, never its value. Update `.env.example` with every variable and a one-line description.
2. **Health endpoint** (`/api/health`): 200 with `{status:"ok"}` when the database answers and the photo store is reachable, 503 otherwise; no version numbers, no error detail in the body; not behind login; not cached.
3. **Photo storage**: keep the existing module's interface in `src/lib/photos/storage.ts`; add an S3-compatible implementation chosen by `PHOTO_STORAGE=local|s3` with `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE`. Photos stay private and are still served only through the authenticated `/photos/[photoId]` route (no public bucket, no signed links in pages). Deleting an item removes its objects. Tests run against the local implementation and, when a MinIO container is available, against S3 as well.
4. **Docker image**: `output: "standalone"`, a multi-stage `Dockerfile` on the Node version in use, running as a non-root user, with the Prisma client generated and the zxing wasm copied at build; `.dockerignore`; `docker-compose.prod.yml` as a reference deployment (app, MySQL, MinIO) reading secrets from an env file that is not committed. Migrations run with `prisma migrate deploy` as a separate, documented command, not at every app start.
5. **Hardening**:
   - security headers: `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` allowing the camera for the own origin only, `frame-ancestors 'none'`, and a Content-Security-Policy that the camera scanner (wasm) and photo previews still pass;
   - sign-in rate limiting through Better Auth's own option, with storage that works across more than one instance;
   - secure cookies in production; `trustedOrigins` and proxy headers documented;
   - the CSV export's photo links use a configured public URL, not the request's host header;
   - no stack traces or query text in production responses.
6. **Deployment guide** (`docs/deployment.md`): the variables, first deploy (migrate, seed the admin, health check), update, rollback, staging versus production, and what to look at when something fails.

## Verify

- Build the image and run the reference compose on other ports than 3000 and 3307, with throwaway secrets generated into a scratch env file that you delete afterwards. Never stop the owner's dev server or the `ris-mysql` container, and never touch `bolt-server-taxify-*` containers.
- In headless Chrome against that production instance: sign in, scan by typing a code, complete the checklist, upload three photos, save, see the item and its photos as a merchant viewer, export CSV. Check that the objects are in MinIO and that the bucket refuses anonymous reads. Check the camera panel still loads with the CSP (fake camera flags).
- Start with a missing and with a placeholder secret: the app refuses and names the variable.
- Stop the database container of the reference deployment: health returns 503.
- Remove every container, volume and scratch file you created.
- `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm build` pass; the owner's dev server still works with `PHOTO_STORAGE` unset; database counts are unchanged.

## Report

Under 500 words: what was built, each verification with its result, the variable list (names only), files changed, and what you did not check.
