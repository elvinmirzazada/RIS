import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLocalStorage, createS3Storage, type PhotoStorage } from "./storage";

let dir: string;
let storage: PhotoStorage;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "ris-storage-"));
  storage = createLocalStorage(dir);
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("local photo storage", () => {
  it("pings a usable folder", async () => {
    await expect(storage.ping()).resolves.toBeUndefined();
  });

  it("puts, gets and deletes, creating folders", async () => {
    await storage.put("photos/a/front.jpg", Buffer.from("hello"));
    expect((await storage.get("photos/a/front.jpg"))?.toString()).toBe("hello");
    await storage.put("photos/a/front.jpg", Buffer.from("again"));
    expect((await storage.get("photos/a/front.jpg"))?.toString()).toBe("again");
    expect(await readdir(path.join(dir, "photos/a"))).toEqual(["front.jpg"]);
    await storage.delete("photos/a/front.jpg");
    expect(await storage.get("photos/a/front.jpg")).toBeNull();
  });

  it("returns null for a missing key and does not fail deleting one", async () => {
    expect(await storage.get("nope/missing.jpg")).toBeNull();
    await expect(storage.delete("nope/missing.jpg")).resolves.toBeUndefined();
  });

  it("refuses keys outside the root", async () => {
    for (const key of ["../x.jpg", "a/../../x.jpg", "/etc/passwd", "", ".."]) {
      await expect(storage.put(key, Buffer.from("x"))).rejects.toThrow();
      await expect(storage.get(key)).rejects.toThrow();
      await expect(storage.delete(key)).rejects.toThrow();
    }
  });
});

// Runs against an S3-compatible store (for example the MinIO container of docker-compose.prod.yml) when
// TEST_S3_ENDPOINT, TEST_S3_BUCKET, TEST_S3_ACCESS_KEY_ID and TEST_S3_SECRET_ACCESS_KEY are set.
const s3 = process.env.TEST_S3_ENDPOINT && process.env.TEST_S3_BUCKET && process.env.TEST_S3_ACCESS_KEY_ID && process.env.TEST_S3_SECRET_ACCESS_KEY;

describe.skipIf(!s3)("S3 photo storage", () => {
  const prefix = `test-${Date.now()}`;
  const make = () =>
    createS3Storage({
      endpoint: process.env.TEST_S3_ENDPOINT,
      region: process.env.TEST_S3_REGION || "us-east-1",
      bucket: process.env.TEST_S3_BUCKET!,
      accessKeyId: process.env.TEST_S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.TEST_S3_SECRET_ACCESS_KEY!,
      forcePathStyle: true,
    });

  it("puts, gets, overwrites and deletes", async () => {
    const store = make();
    const key = `${prefix}/a/front.jpg`;
    await store.put(key, Buffer.from("hello"));
    expect((await store.get(key))?.toString()).toBe("hello");
    await store.put(key, Buffer.from("again"));
    expect((await store.get(key))?.toString()).toBe("again");
    await store.delete(key);
    expect(await store.get(key)).toBeNull();
  });

  it("returns null for a missing key, does not fail deleting one and pings the bucket", async () => {
    const store = make();
    expect(await store.get(`${prefix}/missing.jpg`)).toBeNull();
    await expect(store.delete(`${prefix}/missing.jpg`)).resolves.toBeUndefined();
    await expect(store.ping()).resolves.toBeUndefined();
  });

  it("refuses bad keys", async () => {
    const store = make();
    for (const key of ["../x.jpg", "a/../../x.jpg", "/etc/passwd", "", ".."]) {
      await expect(store.put(key, Buffer.from("x"))).rejects.toThrow();
      await expect(store.get(key)).rejects.toThrow();
    }
  });
});
