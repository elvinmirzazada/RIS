# Deploying to Vercel (personal trial, free plans)

You do these steps by hand; nothing here is run for you. Values (passwords, keys, connection strings) are never written into the repository, into commands you type, or into chat: they go into the provider's page, into Vercel's environment variable form, or into the git-ignored file `.env.hosted`.

| Need | Service |
|---|---|
| Web app | Vercel, Hobby plan (personal, non-commercial use), deployed from your Git repository |
| Database | TiDB Cloud Starter (MySQL-compatible, TLS required) |
| Login | inside the app (Better Auth), nothing extra |
| Photos | Cloudflare R2 through the S3 storage driver (`PHOTO_STORAGE=s3`) |

Free-plan limits are in the README section "Hosting on Vercel". Plan for: 4.5 MB request bodies (the app shrinks photos in the browser to stay under it; catalog CSV files are limited to 4 MB), 5 GiB database storage and 50 million request units a month, 10 GB of photos.

## 0. What you need on the laptop

Node 24 with pnpm, Docker (the backup tool runs the MySQL client from a Docker image), and the repository cloned. Create the file `.env.hosted` in the repository root. It is already git-ignored (`.env*`). You fill it in as you go; it holds the variables of section 6 for the commands you run from the laptop.

## 1. Git

```bash
git add -A && git status        # check that no .env file, storage/ or backups/ is listed
git commit -m "Prepare for Vercel"
git remote add origin <your repository URL>
git push -u origin main
```

If `.env`, `.env.hosted`, `storage/` or `backups/` show up in `git status`, stop and fix `.gitignore` before pushing.

If it fails: `git push` rejected means the remote has commits (`git pull --rebase origin main` first); an authentication error is fixed in your Git host's account settings.

## 2. TiDB Cloud Starter (database)

1. Sign up at https://tidbcloud.com and create a **Starter** instance, **MySQL-compatible**. Choose a region in Europe if one is offered (for example AWS Frankfurt); the region cannot be changed later. Pick the Vercel function region to match: Vercel project Settings, Functions, Function Region (the default `iad1` is in the United States and adds about 100 ms to every query).
2. Open the instance, **Connect**, keep the connection type **Public**. The dialog shows the host (`gateway...tidbcloud.com`), port `4000`, user name and a **Generate Password** button. Generate the password and keep it for the next step; the page shows it once. The user name contains an instance prefix (`abc123.root`); use it exactly, with the prefix.
3. Create the database. In the console open **SQL Editor** and run `CREATE DATABASE ris;` (letters, digits and underscores only; the backup tool needs that).
4. Build the connection string from the dialog's values and put it in `.env.hosted` (never on a command line):
   `DATABASE_URL='mysql://USER:PASSWORD@HOST:4000/ris?sslaccept=strict'`
   Percent-encode special characters in the password (`@` is `%40`, `:` is `%3A`, `/` is `%2F`, `#` is `%23`). `sslaccept=strict` makes both the migration tool and the app use TLS and check the server certificate against the public CAs; do not remove it.

If it fails later with `P1011` or "certificate": the string lost `sslaccept=strict` or the host is wrong. "Access denied": the user name lacks its prefix, or the password was copied wrong (generate a new one in the dialog).

## 3. Cloudflare R2 (photos)

1. In the Cloudflare dashboard open **R2 object storage** (enabling R2 asks for a payment method on some accounts; the free tier is 10 GB; nothing is charged below it).
2. **Create bucket**, a name such as `ris-photos`, Location **Specify jurisdiction**, **European Union (EU)**. The jurisdiction cannot be changed afterwards and changes the endpoint (below). Keep the bucket private: do not enable the public `r2.dev` address or a custom public domain.
3. **R2 object storage, Manage API tokens, Create API token**: permission **Object Read & Write**, scope **Apply to specific buckets only**, choose the bucket. Copy the **Access Key ID** and **Secret Access Key** (shown once) into `.env.hosted` as `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`.
4. The **Account ID** is on the R2 overview page. The S3 endpoint is `https://ACCOUNT_ID.eu.r2.cloudflarestorage.com` for an EU bucket, `https://ACCOUNT_ID.r2.cloudflarestorage.com` without jurisdiction. Region is `auto`.

If `/api/health` later answers 503 with the log line `Health check failed: photo storage`: wrong endpoint (an EU bucket needs the `.eu.` endpoint), wrong bucket name, or the token is not scoped to that bucket. If it still fails, try `S3_FORCE_PATH_STYLE=true`.

## 4. Secret for sign-in sessions

```bash
openssl rand -hex 32 | pbcopy
```

This puts a 64-character secret on the clipboard without showing it or leaving it in the shell history. Paste it into the Vercel form in step 7 (variable `BETTER_AUTH_SECRET`) and then copy something else. Do not reuse your local `.env` value. Changing it later signs everyone out.

## 5. Fill in .env.hosted

`.env.hosted` should contain these names (values from steps 2 and 3, and your own admin login). Single-quote the values. `BETTER_AUTH_SECRET` is not needed for these commands.

```
DATABASE_URL=
PHOTO_STORAGE=s3
S3_ENDPOINT=
S3_REGION=auto
S3_BUCKET=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
SEED_ADMIN_EMAIL=
SEED_ADMIN_PASSWORD=
BACKUP_DB_MODE=image
```

## 6. Create the tables and the first admin (from the laptop)

Load the file into this terminal only, then run the commands. The values stay in the shell's environment, not in the command lines.

```bash
set -a; . ./.env.hosted; set +a
pnpm exec prisma migrate deploy      # creates the tables (the last migration, user_disabled, adds the column that blocks disabled users); migrations never run during the Vercel build
pnpm db:seed                         # creates the admin from SEED_ADMIN_* only (no demo merchant unless SEED_DEMO_MERCHANT=true, which you leave unset); safe to repeat
```

Close the terminal tab afterwards, or run `unset DATABASE_URL S3_ACCESS_KEY_ID S3_SECRET_ACCESS_KEY SEED_ADMIN_PASSWORD`.

Optional, to bring your local data (companies, products, items and photos) instead of starting empty: skip `migrate deploy` and the seed (the restore needs an empty database and an empty bucket), take a backup of the local setup first, then restore it into the hosted one.

```bash
# 1. local backup, in a fresh terminal that has not loaded .env.hosted
pnpm backup                          # writes backups/<timestamp>
# 2. restore into TiDB and R2
set -a; . ./.env.hosted; set +a
pnpm restore -- backups/<timestamp>
```

It prints backup versus restored counts for every table, the photo count and bytes, and exits non-zero on any difference. Your local users and password hashes come across, so you sign in with your local accounts and do not need the seed; the demo users (`@demo.test`) come across too, delete them in the Users page once you have your own accounts.

If it fails: `prisma migrate deploy` with P1001 means the host or port is unreachable (check the connection dialog and that the instance is not paused); P1011 is TLS (step 2); `pnpm db:seed` complaining about `SEED_ADMIN_EMAIL` means the file was not loaded in this terminal; `Docker` errors in `pnpm restore` mean Docker is not running.

## 7. Vercel

1. Sign in at https://vercel.com with your Git account (Hobby plan) and **Add New, Project**, import the repository. The framework is detected as Next.js; keep the defaults (install `pnpm install`, build `pnpm build`).
2. Before the first deploy, open **Environment Variables** and add these for **Production** (Preview is optional and should use its own database, not this one):

| Name | Value |
|---|---|
| `DATABASE_URL` | the string from step 2 |
| `BETTER_AUTH_SECRET` | the secret from step 4 |
| `BETTER_AUTH_URL` | `https://YOUR-PROJECT.vercel.app`, the production address of the project, no trailing slash (change it if you add a custom domain) |
| `PHOTO_STORAGE` | `s3` |
| `S3_ENDPOINT` | from step 3 |
| `S3_REGION` | `auto` |
| `S3_BUCKET` | the bucket name |
| `S3_ACCESS_KEY_ID` | from step 3 |
| `S3_SECRET_ACCESS_KEY` | from step 3 |
| `S3_FORCE_PATH_STYLE` | `false` |

Mark `DATABASE_URL`, `BETTER_AUTH_SECRET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` as **Sensitive** if the form offers it. Optional: `AUTH_TRUSTED_ORIGINS` (a custom domain, https), `APP_TIME_ZONE`. Do not set `AUTH_TRUSTED_PROXIES` on Vercel. The address of the project is only known after the first deploy: if you do not know it yet, deploy once, copy the address from the dashboard, set `BETTER_AUTH_URL`, and **redeploy** (Deployments, the latest one, Redeploy).
3. Under Settings, Functions, set the **Function Region** to the one closest to your TiDB region (step 2). Leave Fluid Compute at its default (on).
4. Click **Deploy**. The build runs `pnpm install` and `pnpm build`; it needs no database and no secrets.

If the build fails: open the failed deployment's log. "Command pnpm not found" or lockfile errors: the repository lacks `pnpm-lock.yaml` or the `packageManager` field. A missing table at run time means step 6 was not run.

## 8. Check it

```bash
curl -fsS https://YOUR-PROJECT.vercel.app/api/health
```

Expected `{"status":"ok"}`. A 503 means the database or the photo store cannot be reached; Vercel project, Logs, shows `Health check failed: configuration`, `database` or `photo storage`. `configuration` lists the variable names at fault in the line before it (never values).

Then open `https://YOUR-PROJECT.vercel.app/login` and sign in with `SEED_ADMIN_EMAIL` and its password. Change nothing else until sign-in works.

If sign-in fails: "invalid origin" or nothing happens: `BETTER_AUTH_URL` differs from the address in the browser (including `www.`); fix it and redeploy. "Too many attempts": five sign-ins a minute per address are allowed; wait a minute. A redirect loop or immediate sign-out: `BETTER_AUTH_SECRET` was changed after sign-in, sign in again.

Tell me when the deployment is live and I will test the main flows.

## 9. Redeploy, back up, roll back

- Redeploy: push to the branch (`git push`); Vercel builds and promotes it. A release that contains a new folder in `prisma/migrations` needs the migration first: back up (below), then `set -a; . ./.env.hosted; set +a; pnpm exec prisma migrate deploy`, then push. Run migrations before the new code goes live; additive ones are safe for the old code.
- Back up (also before every migration): `set -a; . ./.env.hosted; set +a; pnpm backup`. See `docs/runbook-backup-restore.md`.
- Roll back code: Vercel, Deployments, an earlier deployment, **Promote to Production**. The database is not rolled back (migrations go forward only); restore from a backup into an empty database if a migration has to be undone.
- Change an environment variable: edit it in Vercel and redeploy; a change does not apply to running deployments.

## Notes: what is different on Vercel

- **Start-up check:** with no long-running process the configuration check logs its message (variable names only) instead of exiting. Every request that needs the configuration then fails and `/api/health` answers 503. On Vercel `PHOTO_STORAGE` must be `s3`; local disk is refused.
- **Nothing is written to disk at run time** when photos are in R2 (the local-disk driver is the only thing that writes files).
- **Sign-in rate limit:** counters are in the database table `RateLimit`, so they hold across function instances. The client address comes from `X-Forwarded-For`, which Vercel sets to the client's public address and overwrites if a client sends its own (Vercel request-headers page); `AUTH_TRUSTED_PROXIES` stays unset.
- **Content-Security-Policy with a nonce** (`src/proxy.ts`) runs as Next.js Proxy on the Node.js runtime. Every page is rendered on demand, so each response gets its own nonce. Whether Vercel's CDN passes the header and nonce through unchanged is only confirmed after deployment: open the login page with the browser console open and look for CSP errors.
- **Duration:** Hobby functions may run 300 s (default and maximum, Fluid Compute). The CSV export builds up to 50,000 rows in memory (not timed at that size; far inside 300 s) and streams the answer, because a buffered Vercel response is limited to 4.5 MB.
- **Database connections:** each function instance has its own pool of at most 3 connections (`connectionLimit=3`), idle connections close after 5 seconds, none are kept open (`minimumIdle=0`), connect timeout 5 s, wait for a free connection 10 s. These defaults apply when Vercel sets `VERCEL=1`; put `connectionLimit`, `idleTimeout` (seconds) and the other mariadb driver options in `DATABASE_URL` to change them. TiDB Cloud Starter's connection limit is not confirmed here; with several instances running at once keep (instances x 3) well below it.
- **Concurrency on TiDB:** the item save and photo upload run in `READ COMMITTED` transactions, because TiDB reads from the snapshot taken when a transaction begins and would otherwise miss a duplicate saved by a request that held the row lock a moment earlier. MySQL behaves the same either way.
- **Demo data:** `pnpm db:demo` is for local databases and is not needed in production (`public/demo` is git-ignored and absent there). The script now refuses a `DATABASE_URL` whose host is not this machine unless `DEMO_ALLOW_REMOTE=yes`. If you override that on production it first removes any demo data it recognises (companies "Nordic Outfitters" and "Urban Thread", emails `@demo.test`), then creates two companies, three merchants and eight users who all share `DEMO_USER_PASSWORD`, with catalog photo links to `http://localhost:3000` that do not work from the internet and inspection photos uploaded to R2. It never touches other data. Do not run it there.
- **Catalog template download** reads `samples/catalog-example.csv`; the file is packed into that function (`outputFileTracingIncludes` in `next.config.ts`).
