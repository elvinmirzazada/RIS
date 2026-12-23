// pnpm restore -- <backup folder> [--force]: verify checksums, restore the dump and the photos, compare with the manifest.
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { listObjects, s3SourceFromEnv, s3Stats, uploadAll, type S3Source } from "./backup/s3";
import {
  MANIFEST_FILE, cliArgs, countRows, exitOnError, fail, listTables, loadFromFile, photoDirFromEnv,
  photoStats, sha256, targetFromEnv, untar, walkFiles, type DbTarget, type Manifest,
} from "./backup/common";

export async function readManifest(folder: string): Promise<Manifest> {
  try {
    return JSON.parse(await readFile(path.join(folder, MANIFEST_FILE), "utf8")) as Manifest;
  } catch {
    return fail(`${folder} is not a complete backup (no readable ${MANIFEST_FILE}).`);
  }
}

export async function verifyChecksums(folder: string, manifest: Manifest) {
  for (const [file, expected] of Object.entries(manifest.sha256)) {
    let actual: string;
    try {
      actual = await sha256(path.join(folder, file));
    } catch {
      return fail(`Checksum failed: ${file} is missing from ${folder}.`);
    }
    if (actual !== expected) fail(`Checksum failed: ${file} does not match the manifest. The backup is damaged; nothing was restored.`);
  }
}

export type Comparison = { label: string; expected: number; actual: number }[];

export async function restoreBackup(opts: {
  folder: string;
  target: DbTarget;
  photoDir: string;
  force: boolean;
  confirm: string | undefined;
  production: boolean;
  s3?: S3Source | null;
}) {
  const manifest = await readManifest(opts.folder);
  await verifyChecksums(opts.folder, manifest);
  const confirmed = opts.confirm === opts.target.database;

  if (opts.production && !confirmed) {
    fail(`NODE_ENV=production: set RESTORE_CONFIRM=${opts.target.database} to restore into this database.`);
  }
  const tables = await listTables(opts.target);
  if (tables.length > 0 && !(opts.force && confirmed)) {
    fail(`Refusing: database "${opts.target.database}" already has ${tables.length} tables. To overwrite it, pass --force and set RESTORE_CONFIRM=${opts.target.database}.`);
  }
  const existing = opts.s3 ? (await listObjects(opts.s3)).length : (await walkFiles(opts.photoDir)).length;
  if (existing > 0 && !(opts.force && confirmed)) {
    fail(`Refusing: photo ${opts.s3 ? "bucket" : "folder " + opts.photoDir} already has ${existing} files. To unpack over it, pass --force and set RESTORE_CONFIRM=${opts.target.database}.`);
  }

  await loadFromFile(opts.target, path.join(opts.folder, manifest.files.database));
  if (opts.s3) {
    const stage = await mkdtemp(path.join(tmpdir(), "ris-restore-"));
    try {
      await untar(path.join(opts.folder, manifest.files.photos), stage);
      await uploadAll(opts.s3, stage);
    } finally {
      await rm(stage, { recursive: true, force: true });
    }
  } else {
    await untar(path.join(opts.folder, manifest.files.photos), opts.photoDir);
  }

  const counts = await countRows(opts.target);
  const photos = opts.s3 ? await s3Stats(opts.s3) : await photoStats(opts.photoDir);
  const comparison: Comparison = [];
  for (const name of new Set([...Object.keys(manifest.tables), ...Object.keys(counts)])) {
    comparison.push({ label: `table ${name}`, expected: manifest.tables[name] ?? 0, actual: counts[name] ?? 0 });
  }
  comparison.push({ label: "photo files", expected: manifest.photos.files, actual: photos.files });
  comparison.push({ label: "photo bytes", expected: manifest.photos.bytes, actual: photos.bytes });
  return { manifest, comparison, ok: comparison.every((c) => c.expected === c.actual) };
}

export function printComparison(comparison: Comparison) {
  for (const c of comparison) {
    console.log(`  ${c.expected === c.actual ? "ok  " : "DIFF"} ${c.label}: backup ${c.expected}, restored ${c.actual}`);
  }
}

if (process.argv[1]?.endsWith("restore.ts")) {
  exitOnError(async () => {
    const args = cliArgs();
    const force = args.includes("--force");
    const [folder] = args.filter((a) => !a.startsWith("--"));
    if (!folder) fail("Usage: pnpm restore -- <backup folder> [--force]");
    const started = Date.now();
    const r = await restoreBackup({
      folder: path.resolve(folder),
      target: targetFromEnv(),
      photoDir: photoDirFromEnv(),
      force,
      confirm: process.env.RESTORE_CONFIRM,
      production: process.env.NODE_ENV === "production",
      s3: s3SourceFromEnv(),
    });
    console.log(`Restored backup from ${r.manifest.createdAt} (last migration ${r.manifest.lastMigration}) in ${((Date.now() - started) / 1000).toFixed(1)} s`);
    printComparison(r.comparison);
    if (!r.ok) fail("The restored data does not match the manifest.");
    console.log("Restore matches the manifest.");
  });
}
