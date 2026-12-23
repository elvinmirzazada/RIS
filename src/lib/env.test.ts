import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const good = {
  DATABASE_URL: "mysql://u:pw@db:3306/ris",
  BETTER_AUTH_SECRET: "k3Jx9wQp2LmZ8vNb4TrY7uHs1DfGa6Ce",
  BETTER_AUTH_URL: "https://ris.example.org",
};
const prod = { production: true };

function message(source: Record<string, string | undefined>, opts = prod): string {
  try {
    parseEnv(source, opts);
  } catch (e) {
    return (e as Error).message;
  }
  return "";
}

describe("environment check", () => {
  it("accepts a complete production configuration", () => {
    expect(parseEnv(good, prod).PHOTO_STORAGE).toBe("local");
  });

  it("refuses local photo storage on Vercel", () => {
    expect(message({ ...good, VERCEL: "1" })).toContain("PHOTO_STORAGE must be s3 on Vercel");
    const s3 = { PHOTO_STORAGE: "s3", S3_REGION: "auto", S3_BUCKET: "b", S3_ACCESS_KEY_ID: "k", S3_SECRET_ACCESS_KEY: "s" };
    expect(message({ ...good, ...s3, VERCEL: "1" })).toBe("");
  });

  it("accepts an empty development environment", () => {
    expect(parseEnv({}, { production: false }).PHOTO_STORAGE).toBe("local");
  });

  it("names every missing required variable in production", () => {
    const m = message({});
    for (const name of ["DATABASE_URL", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL"]) expect(m).toContain(name);
  });

  it("rejects a short secret, a placeholder secret and a non-https URL, without echoing values", () => {
    const short = message({ ...good, BETTER_AUTH_SECRET: "shortvalue-abc" });
    expect(short).toContain("BETTER_AUTH_SECRET");
    expect(short).not.toContain("shortvalue-abc");
    const placeholder = "change-me-to-a-long-random-string";
    const p = message({ ...good, BETTER_AUTH_SECRET: placeholder });
    expect(p).toContain("BETTER_AUTH_SECRET");
    expect(p).not.toContain(placeholder);
    const url = message({ ...good, BETTER_AUTH_URL: "http://ris.example.org" });
    expect(url).toContain("BETTER_AUTH_URL");
    expect(url).not.toContain("ris.example.org");
  });

  it("requires the S3 variables when PHOTO_STORAGE=s3, in any environment", () => {
    const m = message({ PHOTO_STORAGE: "s3" }, { production: false });
    for (const name of ["S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) expect(m).toContain(name);
  });

  it("rejects an unknown storage driver and treats empty values as unset", () => {
    expect(message({ PHOTO_STORAGE: "ftp" }, { production: false })).toContain("PHOTO_STORAGE");
    expect(parseEnv({ PHOTO_STORAGE: "", S3_BUCKET: "" }, { production: false }).PHOTO_STORAGE).toBe("local");
  });
});
