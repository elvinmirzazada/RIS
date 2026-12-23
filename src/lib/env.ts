import { z } from "zod";

const MIN_SECRET_LENGTH = 32;
const PLACEHOLDER = /change[-_ ]?me|replace[-_ ]?me|placeholder|your[-_ ]|example|^(secret|password|test|dummy)/i;

const text = z.string().optional();
const list = z
  .string()
  .optional()
  .transform((v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : []));

const schema = z.object({
  DATABASE_URL: text,
  BETTER_AUTH_SECRET: text,
  BETTER_AUTH_URL: text,
  AUTH_TRUSTED_ORIGINS: list,
  AUTH_TRUSTED_PROXIES: list,
  PHOTO_STORAGE: z.enum(["local", "s3"]).default("local"),
  PHOTO_STORAGE_DIR: text,
  S3_ENDPOINT: text,
  S3_REGION: text,
  S3_BUCKET: text,
  S3_ACCESS_KEY_ID: text,
  S3_SECRET_ACCESS_KEY: text,
  S3_FORCE_PATH_STYLE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  APP_TIME_ZONE: text,
});

export type Env = z.output<typeof schema> & { production: boolean };

function hasProtocol(value: string, protocols: string[]): boolean {
  try {
    return protocols.includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

// Validates an environment. Problems are reported by variable name only, never by value.
export function parseEnv(source: Record<string, string | undefined>, opts: { production: boolean }): Env {
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) if (value !== undefined && value !== "") cleaned[key] = value;

  const parsed = schema.safeParse(cleaned);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? "environment")))];
    throw new Error(`Invalid configuration: ${names.map((n) => `${n} has an invalid value`).join("; ")}`);
  }
  const env = parsed.data;
  const problems: string[] = [];

  if (env.PHOTO_STORAGE === "s3") {
    for (const name of ["S3_REGION", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const)
      if (!env[name]) problems.push(`${name} is required when PHOTO_STORAGE=s3`);
    if (env.S3_ENDPOINT && !hasProtocol(env.S3_ENDPOINT, ["http:", "https:"])) problems.push("S3_ENDPOINT must be an http or https URL");
  }

  if (opts.production) {
    if (!env.DATABASE_URL) problems.push("DATABASE_URL is required");
    else if (!/^(mysql|mariadb):\/\//.test(env.DATABASE_URL)) problems.push("DATABASE_URL must be a mysql:// URL");
    if (!env.BETTER_AUTH_SECRET) problems.push("BETTER_AUTH_SECRET is required");
    else if (env.BETTER_AUTH_SECRET.length < MIN_SECRET_LENGTH)
      problems.push(`BETTER_AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
    else if (PLACEHOLDER.test(env.BETTER_AUTH_SECRET)) problems.push("BETTER_AUTH_SECRET is a placeholder, set a random value");
    if (!env.BETTER_AUTH_URL) problems.push("BETTER_AUTH_URL is required");
    else if (!hasProtocol(env.BETTER_AUTH_URL, ["https:"])) problems.push("BETTER_AUTH_URL must be an https URL");
    if (source.VERCEL === "1" && env.PHOTO_STORAGE !== "s3") problems.push("PHOTO_STORAGE must be s3 on Vercel, which has no writable disk");
    if (env.AUTH_TRUSTED_ORIGINS.some((o) => !hasProtocol(o, ["https:"]))) problems.push("AUTH_TRUSTED_ORIGINS must contain only https URLs");
  }

  if (problems.length > 0) throw new Error(`Invalid configuration: ${problems.join("; ")}`);
  return { ...env, production: opts.production };
}

let cached: Env | undefined;

// The environment of the running server, validated once and cached. Throws naming the variables at fault.
// During `next build` the production-only rules are skipped, because a build machine carries no secrets.
export function getEnv(): Env {
  if (!cached) {
    const building = process.env.NEXT_PHASE === "phase-production-build";
    cached = parseEnv(process.env, { production: process.env.NODE_ENV === "production" && !building });
  }
  return cached;
}

// The base URL for links that leave the app, such as photo links in the CSV export.
// In production it is the configured URL, never the request's Host header.
export function publicBaseUrl(requestOrigin: string): string {
  const env = getEnv();
  return env.production && env.BETTER_AUTH_URL ? new URL(env.BETTER_AUTH_URL).origin : requestOrigin;
}
