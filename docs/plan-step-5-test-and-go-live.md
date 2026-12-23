# Action plan: MVP step 5, test and go-live

## Context

Steps 1 to 4 are built: logins and roles, companies and merchants, catalog import, scan and match, checklist, photos, grading, the merchant dashboard, export and usage. Step 5 is the last in the roadmap: the 100-garment bench test, fixes from it, the operator walkthrough, a backup and restore test, hosting, and go-live with the pilot merchants.

Much of this step is not code and only the owner can do it (choosing a host, running a real bench, talking to pilot merchants). This plan makes everything else ready so those actions are short.

## Decisions taken as defaults (change them if wrong)

| Topic | Default | Why |
|---|---|---|
| Packaging | One Docker image of the app (`output: "standalone"`), configured only by environment variables | Runs on any host that takes a container; no host is chosen yet |
| Database in production | Managed MySQL 8 in an EU region; the app only needs `DATABASE_URL` | Backups and patching by the provider |
| Photos in production | S3-compatible object storage in an EU region, behind the existing storage module; local disk stays the default for development | Roadmap asks for EU storage; S3 API is offered by every candidate host |
| Backups | Nightly database dump plus a copy of the photos, kept 14 days, restore rehearsed before go-live | Roadmap exit test |
| Environments | Staging and production from the same image, different variables | Bench test runs on staging |

## Packages

| # | Package | Agent | Runs |
|---|---|---|---|
| 20 | Backup and restore: scripts, a rehearsed restore, runbook | Sonnet | Now, beside the designer (touches only `scripts/`, `docs/`, `package.json`) |
| 19 | Production readiness: environment check, health endpoint, S3-compatible photo storage, Docker image, security headers, sign-in rate limit | Sonnet | After the designer's phase 2 |
| 21 | Bench test rehearsal: 100 garments through the real screens in a browser, timings, fixes, and a printable protocol for the real test | Sonnet | After 19 |
| 22 | Operator walkthrough, merchant guide and go-live checklist, with screenshots of the final design | Sonnet | After 21 |

Only one agent at a time may run `pnpm test` or `pnpm build`.

## What only the owner can do

1. Choose the host, the managed MySQL and the object storage (EU region); create staging and production; set the variables listed by package 19.
2. Rotate the local `MYSQL_ROOT_PASSWORD` that appeared in agent output earlier, and use fresh secrets in staging and production.
3. Run the real 100-garment test on a tablet with a scanner, using the protocol from package 21, and send back the tally.
4. Get a real catalog export from each pilot merchant and load it.
5. Decide go-live after the checklist from package 22 is all ticked.

## Exit test for the step

- The production image starts from a clean database, passes its health check, and stores and serves photos from object storage.
- A backup taken from one database and photo store restores into an empty one, and the restored app shows the same items and photos.
- 100 garments pass through scan, check, photos, grade and save with no error, at the pace the roadmap expects, and any item is found in the dashboard within a minute.
- Operators and merchants have a written walkthrough.
