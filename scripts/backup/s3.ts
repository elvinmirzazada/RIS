// Copies photos between an S3-compatible bucket and a local folder, so backup and restore can use one archive format
// for both photo storage modes.
import { createWriteStream } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { parseEnv } from "../../src/lib/env";
import { walkFiles } from "./common";

export type S3Source = { client: S3Client; bucket: string };

// Returns the bucket described by the PHOTO_STORAGE and S3_* variables, or null when photos are on local disk.
export function s3SourceFromEnv(env = process.env): S3Source | null {
  const e = parseEnv(env, { production: false });
  if (e.PHOTO_STORAGE !== "s3") return null;
  return {
    bucket: e.S3_BUCKET!,
    client: new S3Client({
      endpoint: e.S3_ENDPOINT,
      region: e.S3_REGION,
      forcePathStyle: e.S3_FORCE_PATH_STYLE,
      // Newer SDK versions add checksum headers to every request; some S3-compatible stores (R2 among them) have not always accepted them.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      credentials: { accessKeyId: e.S3_ACCESS_KEY_ID!, secretAccessKey: e.S3_SECRET_ACCESS_KEY! },
    }),
  };
}

export async function listObjects(s: S3Source) {
  const objects: { key: string; size: number }[] = [];
  let token: string | undefined;
  do {
    const page = await s.client.send(new ListObjectsV2Command({ Bucket: s.bucket, ContinuationToken: token }));
    for (const o of page.Contents ?? []) objects.push({ key: o.Key!, size: o.Size ?? 0 });
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return objects;
}

export async function s3Stats(s: S3Source) {
  const objects = await listObjects(s);
  return { files: objects.length, bytes: objects.reduce((n, o) => n + o.size, 0) };
}

export async function downloadAll(s: S3Source, dir: string) {
  await mkdir(dir, { recursive: true });
  for (const o of await listObjects(s)) {
    const target = path.resolve(dir, o.key);
    if (!target.startsWith(path.resolve(dir) + path.sep)) throw new Error("Unsafe object key in the bucket.");
    await mkdir(path.dirname(target), { recursive: true });
    const res = await s.client.send(new GetObjectCommand({ Bucket: s.bucket, Key: o.key }));
    await pipeline(res.Body as Readable, createWriteStream(target));
  }
}

export async function uploadAll(s: S3Source, dir: string) {
  const root = path.resolve(dir);
  for (const file of await walkFiles(root)) {
    const key = path.relative(root, file).split(path.sep).join("/");
    await s.client.send(new PutObjectCommand({ Bucket: s.bucket, Key: key, Body: await readFile(file), ContentType: "application/octet-stream" }));
  }
}
