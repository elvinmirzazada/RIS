# Package 20: backup and restore

Read `00-conventions.md` and `docs/plan-step-5-test-and-go-live.md` first.

## Goal

The owner can back up the database and the photos with one command, restore them into an empty environment with one command, and has proof that the restore works.

## Limits for this run

- Another agent (the designer) is editing `src/app/**` and `src/components/**` and runs tests and builds. Do not edit those folders. Do not run `pnpm test` or `pnpm build`. Run only `pnpm lint` and `pnpm exec tsc --noEmit`.
- Touch only `scripts/`, `docs/`, `package.json` (scripts section), `README.md`, `.gitignore`, `.env.example`.
- Never run a restore or any destructive command against the `ris-mysql` container's `ris` database or the `./storage` folder. They hold the owner's and demo data. Rehearse into a throwaway target only.
- Secrets never appear on a host command line, in code, output or your report. Inside a container, use the container's own environment (for example `docker exec ris-mysql sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" ...'`), or a client option file with mode 600 that you delete afterwards.

## Build

1. `scripts/backup.ts` (`pnpm backup`):
   - writes one folder per run under `BACKUP_DIR` (default `./backups`, git-ignored), named by UTC timestamp;
   - database: a consistent dump (`--single-transaction`, routines and triggers, no tablespaces), gzip-compressed. Works two ways, chosen by a variable: through `docker exec` on the local container, or with a `mysqldump` binary against `DATABASE_URL` for a managed database;
   - photos: a tar of `PHOTO_STORAGE_DIR`;
   - a `manifest.json`: time, app migration name last applied, row counts per table, photo file count and total bytes, SHA-256 of each archive;
   - removes backups older than `BACKUP_KEEP_DAYS` (default 14), never the newest one;
   - exits non-zero with a clear message on any failure, and never leaves a half-written folder looking complete (write to a temporary name, rename at the end).
2. `scripts/restore.ts` (`pnpm restore -- <backup folder>`):
   - verifies the checksums first;
   - refuses to run unless the target database has no tables, or `--force` is given together with `RESTORE_CONFIRM` set to the target database name;
   - refuses when `NODE_ENV=production` unless that same confirmation is given;
   - restores the dump, unpacks the photos into `PHOTO_STORAGE_DIR` (which must be empty or absent unless forced), then compares row counts and file count with the manifest and prints the comparison.
3. `scripts/backup-verify.ts` (`pnpm backup:verify`): the rehearsal, fully automatic. Takes a backup of the current local data, starts a throwaway MySQL 8.4 container (name `ris-restore-test`, another host port, no volume), restores into it and into a temporary photo folder in the scratchpad, compares counts and a sample of photo file hashes with the source, prints pass or fail, and removes the container and temporary files in every outcome.
4. `docs/runbook-backup-restore.md`: when backups run and how to schedule them (cron example, and the note that a managed database's own snapshots do not cover photos), how to restore step by step, how long the rehearsal took and with how much data, what is not covered (object storage in production is covered by package 19; say what will change then).

## Done when

- `pnpm backup` twice in a row gives two valid folders; retention removes an artificially old one.
- `pnpm backup:verify` passes, and you also proved it can fail: corrupt one archive in a copy of a backup and show that restore refuses it.
- Restore refuses a non-empty target without the confirmation.
- The `ris` database counts and `./storage` file count are the same before and after your work, and no `ris-restore-test` container or temporary data is left.
- `pnpm lint` and `pnpm exec tsc --noEmit` pass.

## Report

Under 400 words: commands, what the rehearsal compared and its timings, the failure cases you proved, files changed, counts before and after, and what you did not check.
