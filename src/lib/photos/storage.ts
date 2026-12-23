import { randomBytes } from "node:crypto";
import { access, constants, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { parseEnv } from "@/lib/env";

export interface PhotoStorage {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
  // Rejects when the store cannot be reached or written; used by the health check.
  ping(): Promise<void>;
}

export function createLocalStorage(root: string): PhotoStorage {
  const base = path.resolve(root);
  const resolveKey = (key: string): string => {
    if (!key || key.includes("\0") || path.isAbsolute(key)) throw new Error("Invalid storage key.");
    const full = path.resolve(base, key);
    if (!full.startsWith(base + path.sep)) throw new Error("Invalid storage key.");
    return full;
  };
  return {
    async put(key, data) {
      const full = resolveKey(key);
      await mkdir(path.dirname(full), { recursive: true });
      const tmp = `${full}.${randomBytes(6).toString("hex")}.tmp`;
      try {
        await writeFile(tmp, data);
        await rename(tmp, full);
      } catch (e) {
        await rm(tmp, { force: true });
        throw e;
      }
    },
    async get(key) {
      const full = resolveKey(key);
      try {
        return await readFile(full);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT" || (e as NodeJS.ErrnoException).code === "EISDIR") return null;
        throw e;
      }
    },
    async delete(key) {
      await rm(resolveKey(key), { force: true });
    },
    async ping() {
      await mkdir(base, { recursive: true });
      await access(base, constants.R_OK | constants.W_OK);
    },
  };
}

export type S3Config = {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
};

export function createS3Storage(config: S3Config): PhotoStorage {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    // Newer SDK versions add checksum headers to every request; some S3-compatible stores (R2 among them) have not always accepted them.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  const Bucket = config.bucket;
  const checkKey = (key: string): string => {
    if (!key || key.includes("\0") || key.startsWith("/") || key.split("/").some((part) => part === ".." || part === "")) {
      throw new Error("Invalid storage key.");
    }
    return key;
  };
  return {
    async put(key, data) {
      await client.send(new PutObjectCommand({ Bucket, Key: checkKey(key), Body: data, ContentType: "application/octet-stream" }));
    },
    async get(key) {
      try {
        const res = await client.send(new GetObjectCommand({ Bucket, Key: checkKey(key) }));
        return Buffer.from(await res.Body!.transformToByteArray());
      } catch (e) {
        if (e instanceof S3ServiceException && (e.name === "NoSuchKey" || e.$metadata.httpStatusCode === 404)) return null;
        throw e;
      }
    },
    async delete(key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: checkKey(key) }));
    },
    async ping() {
      await client.send(new HeadBucketCommand({ Bucket }));
    },
  };
}

let shared: PhotoStorage | undefined;

export function getPhotoStorage(): PhotoStorage {
  if (!shared) {
    // Read when the store is first used, so tests can point PHOTO_STORAGE_DIR elsewhere; the production checks ran at start.
    const env = parseEnv(process.env, { production: false });
    shared =
      env.PHOTO_STORAGE === "s3"
        ? createS3Storage({
            endpoint: env.S3_ENDPOINT,
            region: env.S3_REGION!,
            bucket: env.S3_BUCKET!,
            accessKeyId: env.S3_ACCESS_KEY_ID!,
            secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
            forcePathStyle: env.S3_FORCE_PATH_STYLE,
          })
        : createLocalStorage(env.PHOTO_STORAGE_DIR || path.resolve(process.cwd(), "storage"));
  }
  return shared;
}
