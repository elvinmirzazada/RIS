// pnpm backup:verify: back up the current data, restore it into a throwaway MySQL container, compare.
import "dotenv/config";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createBackup } from "./backup";
import {
  countRows, exitOnError, fail, photoDirFromEnv, randomSecret, run, sql, targetFromEnv, walkFiles, type DbTarget,
} from "./backup/common";
import { printComparison, restoreBackup } from "./restore";

const CONTAINER = "ris-restore-test";
const SAMPLE = 25;

async function startContainer(database: string) {
  await run("docker", ["rm", "-f", CONTAINER]);
  const env = { ...process.env, MYSQL_ROOT_PASSWORD: randomSecret() };
  const r = await run(
    "docker",
    ["run", "-d", "--name", CONTAINER, "-p", "127.0.0.1::3306", "-e", "MYSQL_ROOT_PASSWORD", "-e", `MYSQL_DATABASE=${database}`, "mysql:8.4"],
    { env },
  );
  if (r.code !== 0) fail(`Cannot start ${CONTAINER}: ${r.stderr.trim()}`);
  const target: DbTarget = { kind: "docker", container: CONTAINER, database };
  for (let i = 0; i < 90; i++) {
    const p = await run("docker", ["exec", CONTAINER, "sh", "-c", 'mysql -h127.0.0.1 -uroot -p"$MYSQL_ROOT_PASSWORD" -e "SELECT 1"']);
    if (p.code === 0) return target;
    await new Promise((res) => setTimeout(res, 2000));
  }
  return fail(`${CONTAINER} did not become ready in 3 minutes.`);
}

async function hash(file: string) {
  return createHash("sha256").update(await readFile(file)).digest("hex");
}

exitOnError(async () => {
  const source = targetFromEnv();
  const photoDir = photoDirFromEnv();
  const work = await mkdtemp(path.join(os.tmpdir(), "ris-verify-"));
  let cleaned = false;
  const cleanup = async () => {
    if (cleaned) return;
    cleaned = true;
    await run("docker", ["rm", "-f", "-v", CONTAINER]);
    await rm(work, { recursive: true, force: true });
  };
  for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => void cleanup().finally(() => process.exit(130)));
  try {
    const t0 = Date.now();
    const backup = await createBackup({ target: source, photoDir, backupDir: path.join(work, "backups"), keepDays: 14 });
    const t1 = Date.now();
    console.log(`Backup taken in ${((t1 - t0) / 1000).toFixed(1)} s: ${Object.values(backup.manifest.tables).reduce((a, b) => a + b, 0)} rows, ${backup.manifest.photos.files} photos`);

    const target = await startContainer(source.database);
    const t2 = Date.now();
    console.log(`Throwaway ${CONTAINER} ready in ${((t2 - t1) / 1000).toFixed(1)} s`);

    const restoredPhotos = path.join(work, "photos");
    const r = await restoreBackup({ folder: backup.dir, target, photoDir: restoredPhotos, force: false, confirm: undefined, production: false });
    console.log(`Restored in ${((Date.now() - t2) / 1000).toFixed(1)} s`);
    printComparison(r.comparison);

    const live = await countRows(source);
    const drift = Object.keys(live).filter((n) => live[n] !== backup.manifest.tables[n]);
    if (drift.length) console.log(`  note: source changed during the run in ${drift.join(", ")} (rows added by another process)`);
    const restored = await countRows(target);
    const mismatch = Object.keys(backup.manifest.tables).filter((n) => restored[n] !== backup.manifest.tables[n]);
    if (mismatch.length) fail(`Table counts differ after restore: ${mismatch.join(", ")}`);
    const migration = await sql(target, "SELECT migration_name FROM _prisma_migrations ORDER BY finished_at DESC, migration_name DESC LIMIT 1;");
    if (migration !== backup.manifest.lastMigration) fail(`Last migration differs: ${migration} vs ${backup.manifest.lastMigration}`);

    const files = (await walkFiles(photoDir)).sort();
    const picked = files.filter((_, i) => i % Math.max(1, Math.floor(files.length / SAMPLE)) === 0).slice(0, SAMPLE);
    let hashed = 0;
    for (const f of picked) {
      const rel = path.relative(photoDir, f);
      let a: string;
      try {
        a = await hash(path.join(restoredPhotos, rel));
      } catch {
        fail(`Photo missing after restore: ${rel}`);
      }
      if (a !== (await hash(f))) fail(`Photo differs after restore: ${rel}`);
      hashed++;
    }
    console.log(`  ok   ${hashed} sampled photo hashes match the source`);
    if (!r.ok) fail("The restored data does not match the manifest.");
    console.log(`PASS: backup and restore verified in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } finally {
    await cleanup();
  }
});
