// Connection settings for the database pool, applied on top of DATABASE_URL. Anything already in the URL wins.
//
// On Vercel (VERCEL=1) each serverless instance (Vercel function) owns one pool, so the pool is small: a few instances times
// connectionLimit must stay under the database's connection limit. Elsewhere the driver's own defaults apply. Idle connections are closed after 5 s
// (idleTimeout is in seconds) and none are kept (minimumIdle=0), so an instance that is suspended holds no connection.
const POOL_DEFAULTS: Record<string, string> = {
  connectionLimit: "3",
  minimumIdle: "0",
  idleTimeout: "5",
  connectTimeout: "5000",
  acquireTimeout: "10000",
};

export function poolUrl(databaseUrl: string | undefined, serverless = process.env.VERCEL === "1"): string {
  // A build machine has no DATABASE_URL and never connects; a bad value is reported by the driver on first use.
  if (!databaseUrl || !URL.canParse(databaseUrl)) return databaseUrl ?? "";
  const url = new URL(databaseUrl);
  for (const [name, value] of serverless ? Object.entries(POOL_DEFAULTS) : []) {
    if (!url.searchParams.has(name)) url.searchParams.set(name, value);
  }
  // `sslaccept=strict` is what the Prisma CLI reads for migrations; the pool driver reads `ssl=true`. One URL serves both.
  if (url.searchParams.get("sslaccept") === "strict" && !url.searchParams.has("ssl")) url.searchParams.set("ssl", "true");
  return url.toString();
}
