# Runbook: backup and restore

## What a backup contains

`pnpm backup` writes one folder per run to `BACKUP_DIR` (default `./backups`), named by UTC time, for example `20261223T121657Z`:

- `database.sql.gz`: dump (`mysqldump --single-transaction --routines --triggers --no-tablespaces`, consistent on MySQL; on TiDB see "Hosted setup"), gzip-compressed.
- `photos.tar`: the photos, from `PHOTO_STORAGE_DIR` (default `./storage`) or, when `PHOTO_STORAGE=s3`, every object of the bucket (see "Photos in S3 mode").
- `manifest.json`: time, last applied migration, row count per table, photo file count and bytes, SHA-256 of both archives.

The folder is built under a `.tmp-` name and renamed when complete, so a folder with a timestamp name is always whole. Backups older than `BACKUP_KEEP_DAYS` (default 14) are removed after each successful run, never the newest. On any failure the command exits with a non-zero code and a `FAILED:` message.

Database access has three modes, set by `BACKUP_DB_MODE`:

- `docker` (default): runs `mysqldump` inside the container `BACKUP_DB_CONTAINER` (default `ris-mysql`) with the container's own root password. For local and single-server setups.
- `binary`: runs `mysqldump` and `mysql` from the PATH against `DATABASE_URL` (password passed in the child's environment, never on a command line). Use this for a managed database; the user needs SELECT, SHOW VIEW, TRIGGER, LOCK TABLES and, for the restore, create and drop rights.
- `image`: like `binary`, but the client runs in a throwaway Docker container (`BACKUP_DB_IMAGE`, default `mysql:8.4`), so nothing but Docker has to be installed. The password reaches the container by variable name only (`docker run -e MYSQL_PWD`). A database on this machine (`localhost`) is reached through `host.docker.internal`. Use this for TiDB Cloud.

When `DATABASE_URL` carries `ssl=true` or `sslaccept=strict`, `binary` and `image` mode connect with `--ssl-mode=VERIFY_IDENTITY` (certificate and host name checked against the public CAs). `BACKUP_DB_SSL_MODE` overrides it (any `mysql --ssl-mode` value).

## Photos in S3 mode

With `PHOTO_STORAGE=s3` the same commands work: set `PHOTO_STORAGE` and the `S3_*` variables (as in the app) in the environment of the backup. `pnpm backup` downloads every object of `S3_BUCKET` into a temporary folder inside the backup, packs it into the same `photos.tar`, and the manifest counts objects and bytes. `pnpm restore` unpacks the tar and uploads each file to the bucket named by `S3_BUCKET`, then compares the object count and bytes with the manifest. It refuses a bucket that already has objects unless `--force` and `RESTORE_CONFIRM` are given, like a non-empty database. Restore into an empty bucket (a new one for a rehearsal). Keys are kept, so the restored `Photo` rows point at the restored objects.

The backup machine needs disk space for all photos once while the backup runs, and it reads the whole bucket every night; at a large photo count prefer bucket versioning plus replication to a second region (provider feature) and keep this script for the database and for rehearsals. Verified on 2026-12-23 against MinIO: 3 objects backed up and restored into a second bucket and database, all table counts, object count and bytes equal. `pnpm backup:verify` rehearses local-disk mode only.

## Hosted setup (TiDB Cloud and R2)

From the laptop, with the hosted variables loaded from the git-ignored `.env.hosted` (`DATABASE_URL` with `?sslaccept=strict`, `BACKUP_DB_MODE=image`, `PHOTO_STORAGE=s3` and the `S3_*` variables of the R2 bucket):

```
set -a; . ./.env.hosted; set +a
pnpm backup                              # database dump plus every photo object, into ./backups/<timestamp>
pnpm restore -- backups/<timestamp>      # into an empty database and an empty bucket
```

- **Not a point-in-time snapshot on TiDB.** `mysqldump --single-transaction` does not work on TiDB (checked on v7.5.1 and v8.5.3: mysqldump sends `UNLOCK TABLES`, which ends TiDB's transaction, and its next `SAVEPOINT` fails). On TiDB the backup detects the server and reads the tables one after another with `--skip-lock-tables`. A row saved while the dump runs can appear in one table and not in another (a photo row without its item, for instance; the restore turns foreign key checks off, so it still loads). Run backups when nobody is saving items, and check the printed counts; take a second backup if rows changed during the run.
- TiDB Cloud's own backups and restore cover the database only; the photo objects in R2 are covered only by this tar (or R2's own features).
- `pnpm backup` reads the whole bucket; at 10 GB free storage that is within what a laptop can hold, but it counts as read operations against the free monthly allowance.
- Verified locally against throwaway TiDB containers (v7.5.1 and v8.5.3, with and without TLS): dump of a MySQL database restored into TiDB, TiDB dump restored into TiDB, all table counts, photo file count and bytes equal. Not verified against the real TiDB Cloud and R2 until the first hosted backup; run one right after the first deployment, and a restore rehearsal into a second empty TiDB database.

## When to run

Nightly, plus before every deploy that includes a migration. Example cron entry (03:15 every night, on the machine that holds the photos):

```
15 3 * * * cd /srv/ris && /usr/bin/env pnpm backup >> /var/log/ris-backup.log 2>&1
```

Copy `BACKUP_DIR` off the machine (another host or a bucket in another region); a backup on the same disk does not survive the disk. A managed database's own snapshots cover only the database, not the photos, so the photo tar from this script (or the bucket's own versioning and replication, see "Photos in S3 mode") is still needed.

## Restore, step by step

1. Create an empty database (the app's `DATABASE_URL` pointing at it) and make sure `PHOTO_STORAGE_DIR` is empty or does not exist. Do not start the app yet.
2. Run `pnpm restore -- backups/<timestamp>`.
3. The command verifies both SHA-256 sums first; a damaged archive stops it before anything is touched.
4. It refuses when the database has any tables or the photo folder has files. To overwrite on purpose: `RESTORE_CONFIRM=<database name> pnpm restore -- <folder> --force`. With `NODE_ENV=production` the same `RESTORE_CONFIRM` is required even for an empty target.
5. It prints backup versus restored counts for every table, the photo files and the photo bytes, and exits non-zero on any difference.
6. Start the app and open the dashboard to confirm items and photos.

With `--force`, the dump replaces every table; photo files are unpacked over the folder (files not in the backup are left in place).

## Rehearsal

`pnpm backup:verify` takes a backup of the current local data (into a temporary folder), starts a throwaway `mysql:8.4` container `ris-restore-test` (no volume, random host port, random password), restores into it and into a temporary photo folder, compares table counts, the last migration, photo file count and bytes, and the SHA-256 of 25 sampled photos with the source, prints PASS or FAIL, and removes the container and temporary files in every outcome. Set `TMPDIR` to choose where the temporary files go.

Measured on 2026-12-23 with 977 rows in 11 tables and 215 photos (6.6 MB): backup 0.4 s, container ready 6.4 s, restore 0.4 s, 7.4 s in total. Corrupting one byte of an archive makes `pnpm restore` stop with a checksum error; a non-empty database, `--force` without `RESTORE_CONFIRM`, and `NODE_ENV=production` without it are refused. Times grow with data, mainly the photo tar; rerun the rehearsal after go-live and after any storage change.

## Not covered

- Point-in-time recovery between nightly backups (up to a day of data is lost); a managed database's binary-log recovery can narrow that.
- Backups taken while operators are saving items are consistent for the database, but a photo written between the dump and the tar may be missing a row or a row may lack a file by one item; take backups at night or accept this.
- Encryption of the backup folder at rest; the host or bucket must provide it.
