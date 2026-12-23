# Deployment guide

This page covers the Docker image. For the free hosted trial on Vercel, TiDB Cloud and Cloudflare R2 see `docs/deploy-vercel.md`.

The app ships as one Docker image, configured only by environment variables. It needs a MySQL 8 database and, in production, an S3-compatible bucket for photos. `docker-compose.prod.yml` is a reference deployment (app, MySQL, MinIO) for one host; on a managed platform use the same image with a managed database and bucket and set the same variables.

## Variables

Names only; descriptions are in `.env.example`. Never commit values.

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | production | `mysql://user:password@host:3306/database`. MySQL 8 needs `?allowPublicKeyRetrieval=true` (private network) or `?ssl=true` (managed database; `?sslaccept=strict` does the same for the app and also satisfies the Prisma migration tool, which is what TiDB Cloud needs), otherwise the app cannot log in again after a database restart. |
| `BETTER_AUTH_SECRET` | production | At least 32 random characters (`openssl rand -hex 32`). Placeholders are refused. Changing it signs everyone out. |
| `BETTER_AUTH_URL` | production | Public address, https only. Also the base of the photo links in the CSV export. |
| `AUTH_TRUSTED_ORIGINS` | no | Extra https origins allowed to sign in, comma-separated. |
| `AUTH_TRUSTED_PROXIES` | no | IPs or CIDR ranges of your reverse proxies. See "Behind a proxy". |
| `PHOTO_STORAGE` | no | `local` (default) or `s3`. |
| `PHOTO_STORAGE_DIR` | no | Local mode only. The image uses `/data/photos`; mount a volume there. |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` | with `s3` | `S3_ENDPOINT` is unset for AWS S3; `S3_FORCE_PATH_STYLE=true` for MinIO and most self-hosted stores. |
| `APP_TIME_ZONE` | no | Business time zone, default `Europe/Tallinn`. |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | first deploy | Used once by the seed command. |

The app checks its configuration at start. In production it exits (on Vercel it logs the same message and every request that needs the configuration fails, because there is no long-running process to stop; `/api/health` answers 503 and the log line says `configuration`) with code 1 and a message naming each wrong variable (never its value) when a required one is missing, the secret is short or a placeholder, `BETTER_AUTH_URL` or `AUTH_TRUSTED_ORIGINS` is not https, or `PHOTO_STORAGE=s3` lacks an S3 setting. In development nothing extra is required.

## First deploy (reference compose)

1. `cp .env.production.example .env.production`, fill it in (letters and digits in passwords), keep it out of version control. Every command below uses `--env-file .env.production`; define `dc() { docker-compose --env-file .env.production -f docker-compose.prod.yml "$@"; }` for brevity.
2. Start the database and storage: `dc up -d db minio create-bucket`. The bucket is created private.
3. Migrate: `dc --profile tools run --rm tools pnpm exec prisma migrate deploy`. Migrations never run when the app starts.
4. Seed the first admin: `dc --profile tools run --rm tools pnpm db:seed`. It is safe to repeat. It creates only the admin; the empty "Demo Merchant" is created only with `SEED_DEMO_MERCHANT=true`, which you leave unset in production.
5. Start the app: `dc up -d --build app`.
6. Health: `curl -fsS http://127.0.0.1:3000/api/health` returns `{"status":"ok"}` (HTTP 200). 503 means the database or the photo store cannot be reached; the app's log line `Health check failed: database|photo storage` says which.
7. Put a TLS reverse proxy in front (the app port is bound to 127.0.0.1 by default), sign in as the admin, and change nothing else until the proxy forwards `X-Forwarded-For`.

On a platform without compose: build with `docker build --target runner -t ris .`, run migrations and the seed from an image built with `--target tools`, give both the same variables.

## Update

1. Back up first (`pnpm backup`, see `docs/runbook-backup-restore.md`), always when the release has a migration.
2. `git pull`, then `dc build app tools`.
3. `dc --profile tools run --rm tools pnpm exec prisma migrate deploy`.
4. `dc up -d app`, then check `/api/health` and sign in.

## Rollback

Migrations only move forward. Without a migration in the release: deploy the previous image (`git checkout <tag>`, `dc up -d --build app`). With a migration: redeploy the previous image only if the old code still works with the new schema (additive migrations usually do); otherwise restore the backup taken in step 1 of the update into an empty database and bucket (`docs/runbook-backup-restore.md`) and start the previous image. Data entered after the backup is lost.

## Staging and production

Same image, separate variables: a separate database, bucket, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` for each, never shared. Run the bench test on staging. Promote by deploying the same git tag to production after its migration ran there.

## Photos

Photos are private objects. They are served only through `/photos/<id>` after the app checks the signed-in user's access; there are no public bucket policies and no signed links. Keep the bucket private and give the app's key read, write and delete rights on that bucket only. Discarding an item deletes its objects. Backing up photos in `s3` mode is described in `docs/runbook-backup-restore.md`.

## Security settings

- Sent by the app in production: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera for the own origin only), `X-Frame-Options: DENY`, and a `Content-Security-Policy` with a per-request nonce, `frame-ancestors 'none'`, `wasm-unsafe-eval` for the barcode decoder and `blob:` for photo previews and the camera stream (`src/proxy.ts`, `next.config.ts`). The camera needs https or localhost.
- Cookies are `Secure` in production. Sign-in is limited to 5 attempts per minute per client address, counted in the database so it holds across instances (`rateLimit` in `src/lib/auth.ts`). Other auth endpoints allow 100 per minute.
- Production responses carry no stack traces or query text; failures are logged on the server only.

### Behind a proxy

The proxy must terminate TLS, forward `Host` and `X-Forwarded-For` (set by the proxy, replacing any value from the client), and not buffer streamed responses. The sign-in limit is keyed on the client address from `X-Forwarded-For`; when the header holds several addresses it is trusted only if `AUTH_TRUSTED_PROXIES` lists your proxies (IPs or CIDR ranges, not a broad private range). Without the proxy list, the header is read when it holds one address. A different address in `Origin` than `BETTER_AUTH_URL` is refused at sign-in unless listed in `AUTH_TRUSTED_ORIGINS`. Scale out by running more app containers behind the proxy; nothing is kept in app memory except caches.

## When something fails

- App exits at start: `docker logs <app container>`; the first line names the variables.
- `/api/health` 503: read the log line `Health check failed: ...`. Database: container, `DATABASE_URL`, `allowPublicKeyRetrieval`/`ssl`. Photo storage: endpoint, bucket exists, key rights, `S3_FORCE_PATH_STYLE`.
- Everyone gets "too many attempts": the rate limit is shared by clients behind one address; check that the proxy forwards the real client address (`AUTH_TRUSTED_PROXIES`). Counters sit in the `RateLimit` table.
- Sign-in refused from a new address: add the origin to `AUTH_TRUSTED_ORIGINS`.
- Camera panel blank: the page must be https; check the browser console for CSP messages and that `/vendor/zxing_reader.wasm` loads.
- Photos missing in the UI but rows exist: bucket or `PHOTO_STORAGE_DIR` differs from the one used when they were saved.
