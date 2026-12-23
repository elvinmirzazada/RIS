// Connection settings for the database pool, applied on top of DATABASE_URL. Anything already in the URL wins.
//
// On Vercel (VERCEL=1) each serverless instance (Vercel function) owns one pool, so the pool is small: a few instances times
// connectionLimit must stay under the database's connection limit. Elsewhere the driver's own defaults apply. Idle connections are closed after 5 s
// (idleTimeout is in seconds) and none are kept (minimumIdle=0), so an instance that is suspended holds no connection.
const POOL_DEFAULTS: Record<string, string> = {
  connectionLimit: "3",
  minimumIdle: "0",
  idleTimeout: "5",
};

// Applied everywhere. The driver's own connect timeout is 1 s, too short for a TLS connection to a hosted database from a laptop
// or a cold function (measured about 2 s to TiDB Cloud), which fails as "pool failed to retrieve a connection".
const TIMEOUT_DEFAULTS: Record<string, string> = {
  connectTimeout: "10000",
  acquireTimeout: "15000",
};

export function poolUrl(databaseUrl: string | undefined, serverless = process.env.VERCEL === "1"): string {
  // A build machine has no DATABASE_URL and never connects; a bad value is reported by the driver on first use.
  if (!databaseUrl || !URL.canParse(databaseUrl)) return databaseUrl ?? "";
  const url = new URL(databaseUrl);
  for (const [name, value] of Object.entries({ ...(serverless ? POOL_DEFAULTS : {}), ...TIMEOUT_DEFAULTS })) {
    if (!url.searchParams.has(name)) url.searchParams.set(name, value);
  }
  // `sslaccept=strict` is what the Prisma CLI reads for migrations; the pool driver reads `ssl=true`. One URL serves both.
  if (url.searchParams.get("sslaccept") === "strict" && !url.searchParams.has("ssl")) url.searchParams.set("ssl", "true");
  return url.toString();
}
