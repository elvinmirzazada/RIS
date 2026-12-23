// pnpm backup: database dump + photos tar + manifest, one folder per run under BACKUP_DIR.
import "dotenv/config";
import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { downloadAll, s3SourceFromEnv, type S3Source } from "./backup/s3";
import {
  DB_FILE, MANIFEST_FILE, PHOTOS_FILE, countRows, dumpToFile, exitOnError, fail, lastMigration,
  photoDirFromEnv, photoStats, sha256, tarDirectory, targetFromEnv, type DbTarget, type Manifest,
} from "./backup/common";

const FOLDER = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/;

export function folderTime(name: string) {
  const m = FOLDER.exec(name);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}

export async function createBackup(opts: { target: DbTarget; photoDir: string; backupDir: string; keepDays: number; s3?: S3Source | null }) {
  const now = new Date();
  const name = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const finalDir = path.join(opts.backupDir, name);
  const tmpDir = path.join(opts.backupDir, `.tmp-${name}`);
  await mkdir(opts.backupDir, { recursive: true });
  await rm(tmpDir, { recursive: true, force: true });
  try {
    await mkdir(tmpDir);
    await dumpToFile(opts.target, path.join(tmpDir, DB_FILE));
    // With photos in a bucket, the objects are first copied into a staging folder, so the archive is the same as for local disk.
    const photoDir = opts.s3 ? path.join(tmpDir, "photos-stage") : opts.photoDir;
    if (opts.s3) await downloadAll(opts.s3, photoDir);
    await tarDirectory(photoDir, path.join(tmpDir, PHOTOS_FILE));
    const manifest: Manifest = {
      createdAt: now.toISOString(),
      database: opts.target.database,
      lastMigration: await lastMigration(opts.target),
      tables: await countRows(opts.target),
      photos: await photoStats(photoDir),
      files: { database: DB_FILE, photos: PHOTOS_FILE },
      sha256: {
        [DB_FILE]: await sha256(path.join(tmpDir, DB_FILE)),
        [PHOTOS_FILE]: await sha256(path.join(tmpDir, PHOTOS_FILE)),
      },
    };
    if (opts.s3) await rm(photoDir, { recursive: true, force: true });
    await writeFile(path.join(tmpDir, MANIFEST_FILE), JSON.stringify(manifest, null, 2) + "\n");
    await rename(tmpDir, finalDir);
    return { dir: finalDir, manifest, removed: await applyRetention(opts.backupDir, opts.keepDays, now.getTime()) };
  } catch (e) {
    await rm(tmpDir, { recursive: true, force: true });
    throw e;
  }
}

async function applyRetention(backupDir: string, keepDays: number, nowMs: number) {
  const names = (await readdir(backupDir)).filter((n) => folderTime(n) !== null).sort();
  const newest = names[names.length - 1];
  const cutoff = nowMs - keepDays * 86_400_000;
  const removed: string[] = [];
  for (const n of names) {
    if (n !== newest && folderTime(n)! < cutoff) {
      await rm(path.join(backupDir, n), { recursive: true, force: true });
      removed.push(n);
    }
  }
  for (const n of await readdir(backupDir)) {
    const t = n.startsWith(".tmp-") ? folderTime(n.slice(5)) : null;
    if (t !== null && t < nowMs - 86_400_000) await rm(path.join(backupDir, n), { recursive: true, force: true });
  }
  return removed;
}

if (process.argv[1]?.endsWith("backup.ts")) {
  exitOnError(async () => {
    const keepDays = Number(process.env.BACKUP_KEEP_DAYS ?? 14);
    if (!Number.isFinite(keepDays) || keepDays < 1) fail("BACKUP_KEEP_DAYS must be a number of at least 1.");
    const photoDir = photoDirFromEnv();
    const backupDir = path.resolve(process.env.BACKUP_DIR || "backups");
    const started = Date.now();
    const r = await createBackup({ target: targetFromEnv(), photoDir, backupDir, keepDays, s3: s3SourceFromEnv() });
    const m = r.manifest;
    console.log(`Backup written to ${r.dir}`);
    console.log(`  database ${m.database}, last migration ${m.lastMigration}, ${Object.keys(m.tables).length} tables, ${Object.values(m.tables).reduce((a, b) => a + b, 0)} rows`);
    console.log(`  photos ${m.photos.files} files, ${m.photos.bytes} bytes`);
    if (r.removed.length) console.log(`  removed old backups: ${r.removed.join(", ")}`);
    console.log(`  took ${((Date.now() - started) / 1000).toFixed(1)} s`);
  });
}
