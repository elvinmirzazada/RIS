import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";

export type DbTarget =
  | { kind: "docker"; container: string; database: string }
  | {
      kind: "binary" | "image";
      host: string;
      port: string;
      user: string;
      password: string;
      database: string;
      // mysql client --ssl-mode, set when DATABASE_URL asks for TLS
      sslMode?: string;
      // image mode: the Docker image that carries mysql and mysqldump
      image?: string;
    };

export type Manifest = {
  createdAt: string;
  database: string;
  lastMigration: string | null;
  tables: Record<string, number>;
  photos: { files: number; bytes: number };
  files: { database: string; photos: string };
  sha256: Record<string, string>;
};

export const DB_FILE = "database.sql.gz";
export const PHOTOS_FILE = "photos.tar";
export const MANIFEST_FILE = "manifest.json";

export function fail(message: string): never {
  throw new Error(message);
}

export function run(
  cmd: string,
  args: string[],
  opts: { input?: string; env?: NodeJS.ProcessEnv } = {},
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { env: opts.env ?? process.env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => reject(new Error(`Cannot run ${cmd}: ${e.message}`)));
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
    child.stdin.on("error", () => {});
    child.stdin.end(opts.input ?? "");
  });
}

export function databaseNameFromUrl(url: string) {
  const name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  if (!/^[A-Za-z0-9_]+$/.test(name)) fail("DATABASE_URL must end in a database name of letters, digits and underscores.");
  return name;
}

export function targetFromEnv(env = process.env): DbTarget {
  const url = env.DATABASE_URL;
  if (!url) fail("DATABASE_URL is not set.");
  const database = databaseNameFromUrl(url);
  const mode = env.BACKUP_DB_MODE ?? "docker";
  if (mode === "docker") return { kind: "docker", container: env.BACKUP_DB_CONTAINER || "ris-mysql", database };
  if (mode !== "binary" && mode !== "image") fail('BACKUP_DB_MODE must be "docker", "binary" or "image".');
  const u = new URL(url);
  const wantsTls = u.searchParams.get("ssl") === "true" || u.searchParams.get("sslaccept") === "strict";
  const sslMode = env.BACKUP_DB_SSL_MODE || (wantsTls ? "VERIFY_IDENTITY" : undefined);
  if (sslMode && !/^(DISABLED|PREFERRED|REQUIRED|VERIFY_CA|VERIFY_IDENTITY)$/.test(sslMode)) fail("BACKUP_DB_SSL_MODE is not a mysql --ssl-mode value.");
  return {
    kind: mode,
    sslMode,
    image: env.BACKUP_DB_IMAGE || "mysql:8.4",
    host: u.hostname,
    port: u.port || "3306",
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database,
  };
}

// Builds the command that talks to the database; secrets stay in the container's or the child's environment.
function clientCommand(t: DbTarget, tool: "mysql" | "mysqldump", extra: string[]) {
  if (t.kind === "docker") {
    const script = `exec ${tool} -uroot -p"$MYSQL_ROOT_PASSWORD" "$@"`;
    return {
      cmd: "docker",
      args: ["exec", "-i", t.container, "sh", "-c", script, "sh", ...extra, t.database],
      env: process.env,
    };
  }
  const connection = ["-h", t.host, "-P", t.port, "-u", t.user, ...(t.sslMode ? [`--ssl-mode=${t.sslMode}`] : []), ...extra, t.database];
  const env = { ...process.env, MYSQL_PWD: t.password };
  if (t.kind === "image") {
    // The client runs in a throwaway container; the password goes in by variable name (`-e MYSQL_PWD`), never as an argument.
    // A database on this machine is reached through the Docker host alias.
    const host = ["localhost", "127.0.0.1", "::1"].includes(t.host) ? "host.docker.internal" : t.host;
    connection[1] = host;
    return { cmd: "docker", args: ["run", "--rm", "-i", "-e", "MYSQL_PWD", t.image ?? "mysql:8.4", tool, ...connection], env };
  }
  return { cmd: tool, args: connection, env };
}

export async function sql(t: DbTarget, query: string) {
  const { cmd, args, env } = clientCommand(t, "mysql", ["-N", "-B"]);
  const r = await run(cmd, args, { input: query, env });
  if (r.code !== 0) fail(`SQL failed: ${r.stderr.replace(/mysql: \[Warning\][^\n]*\n?/g, "").trim()}`);
  return r.stdout.trim();
}

export async function listTables(t: DbTarget) {
  const out = await sql(t, "SHOW FULL TABLES WHERE Table_type = 'BASE TABLE';");
  return out ? out.split("\n").map((l) => l.split("\t")[0]) : [];
}

export async function countRows(t: DbTarget) {
  const counts: Record<string, number> = {};
  const tables = await listTables(t);
  if (tables.length === 0) return counts;
  const query = tables.map((n) => `SELECT '${n}', COUNT(*) FROM \`${n}\``).join(" UNION ALL ") + ";";
  for (const line of (await sql(t, query)).split("\n")) {
    const [name, n] = line.split("\t");
    counts[name] = Number(n);
  }
  return counts;
}

export async function lastMigration(t: DbTarget) {
  const tables = await listTables(t);
  if (!tables.includes("_prisma_migrations")) return null;
  const out = await sql(t, "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at DESC, migration_name DESC LIMIT 1;");
  return out || null;
}

export async function isTiDb(t: DbTarget) {
  return /tidb/i.test(await sql(t, "SELECT VERSION();"));
}

export async function dumpToFile(t: DbTarget, file: string) {
  // mysqldump's --single-transaction does not work on TiDB: it sends UNLOCK TABLES, which ends TiDB's transaction, and its next
  // SAVEPOINT fails (checked on TiDB 7.5.1). On TiDB the tables are read one after another instead, so the dump is not
  // a single point in time; back up while nobody is saving items.
  const consistency = (await isTiDb(t)) ? ["--skip-lock-tables"] : ["--single-transaction"];
  const { cmd, args, env } = clientCommand(t, "mysqldump", [
    ...consistency, "--routines", "--triggers", "--no-tablespaces", "--default-character-set=utf8mb4",
  ]);
  const child = spawn(cmd, args, { env, stdio: ["ignore", "pipe", "pipe"] });
  let stderr = "";
  child.stderr.on("data", (d) => (stderr += d));
  const exit = new Promise<number>((resolve, reject) => {
    child.on("error", (e) => reject(new Error(`Cannot run ${cmd}: ${e.message}`)));
    child.on("close", (c) => resolve(c ?? 1));
  });
  const piped = pipeline(child.stdout, createGzip(), createWriteStream(file));
  const [code] = await Promise.all([exit, piped.catch(() => {})]);
  if (code !== 0) fail(`mysqldump failed: ${stderr.replace(/mysqldump: \[Warning\][^\n]*\n?/g, "").trim()}`);
  if ((await stat(file)).size < 100) fail("mysqldump produced an empty dump.");
}

export async function loadFromFile(t: DbTarget, file: string) {
  const { cmd, args, env } = clientCommand(t, "mysql", ["--default-character-set=utf8mb4"]);
  const child = spawn(cmd, args, { env, stdio: ["pipe", "ignore", "pipe"] });
  let stderr = "";
  child.stderr.on("data", (d) => (stderr += d));
  const exit = new Promise<number>((resolve, reject) => {
    child.on("error", (e) => reject(new Error(`Cannot run ${cmd}: ${e.message}`)));
    child.on("close", (c) => resolve(c ?? 1));
  });
  const piped = pipeline(createReadStream(file), createGunzip(), child.stdin);
  const [code] = await Promise.all([exit, piped.catch(() => {})]);
  if (code !== 0) fail(`Loading the dump failed: ${stderr.replace(/mysql: \[Warning\][^\n]*\n?/g, "").trim()}`);
}

export async function sha256(file: string) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}

export async function walkFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return out;
    throw e;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walkFiles(full)));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

export async function photoStats(dir: string) {
  const files = await walkFiles(dir);
  let bytes = 0;
  for (const f of files) bytes += (await stat(f)).size;
  return { files: files.length, bytes };
}

export function photoDirFromEnv(env = process.env) {
  return path.resolve(env.PHOTO_STORAGE_DIR || path.join(process.cwd(), "storage"));
}

export async function tarDirectory(dir: string, file: string) {
  const files = await walkFiles(dir);
  const r = files.length === 0
    ? await run("tar", ["-cf", file, "-T", "/dev/null"])
    : await run("tar", ["-cf", file, "-C", dir, "."]);
  if (r.code !== 0) fail(`tar failed: ${r.stderr.trim()}`);
}

export async function untar(file: string, dir: string) {
  await mkdir(dir, { recursive: true });
  const r = await run("tar", ["-xf", file, "-C", dir]);
  if (r.code !== 0) fail(`Unpacking photos failed: ${r.stderr.trim()}`);
}

export function randomSecret() {
  return randomBytes(18).toString("hex");
}

export function cliArgs() {
  return process.argv.slice(2).filter((a) => a !== "--");
}

export function exitOnError(main: () => Promise<void>) {
  main().catch((e) => {
    console.error(`FAILED: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  });
}
