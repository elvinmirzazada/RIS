import { randomBytes } from "node:crypto";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import "dotenv/config";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { createTestMerchant, cleanupTag, newTestTag } from "@/lib/test-helpers";
import { createUser } from "@/lib/users";
import { type Actor, MAX_PHOTO_BYTES, NOT_A_PHOTO, readPhoto, savePhoto } from "./photos";
import { getPhotoStorage } from "./storage";

const tag = newTestTag();
let dir: string;
let merchantId: string;
let otherMerchantId: string;
let itemId: string;
let op: Actor;
let otherOp: Actor;
let merchantUser: Actor;
let otherMerchantUser: Actor;
const admin: Actor = { id: `admin-${tag}`, role: Role.ADMIN, merchantId: null, companyId: null };

async function user(label: string, role: "OPERATOR" | "MERCHANT", mId?: string): Promise<Actor> {
  const r = await createUser({
    email: `${label}-${tag}@example.test`,
    name: `${label} ${tag}`,
    role,
    merchantId: mId,
    password: randomBytes(18).toString("base64url"),
  });
  if (!r.ok) throw new Error(r.error);
  return { id: r.userId, role: role === "OPERATOR" ? Role.OPERATOR : Role.MERCHANT, merchantId: mId ?? null, companyId: null };
}

const solid = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 30, b: 30 } } });

async function exists(key: string) {
  return (await getPhotoStorage().get(key)) !== null;
}

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "ris-photos-"));
  process.env.PHOTO_STORAGE_DIR = dir;
  merchantId = (await createTestMerchant({ name: `Photos ${tag}`, gradeActions: {} })).id;
  otherMerchantId = (await createTestMerchant({ name: `Photos other ${tag}`, gradeActions: {} })).id;
  op = await user("pop", "OPERATOR");
  otherOp = await user("pop2", "OPERATOR");
  merchantUser = await user("pmu", "MERCHANT", merchantId);
  otherMerchantUser = await user("pmu2", "MERCHANT", otherMerchantId);
  itemId = (await prisma.item.create({ data: { merchantId, operatorId: op.id } })).id;
});

afterAll(async () => {
  await cleanupTag(tag);
  await rm(dir, { recursive: true, force: true });
  await prisma.$disconnect();
});

describe("savePhoto", () => {
  it("stores a resized JPEG without metadata", async () => {
    const big = await solid(3000, 2000)
      .withMetadata({ orientation: 6, exif: { IFD3: { GPSLatitudeRef: "N", GPSLatitude: "59/1 0/1 0/1" } } })
      .jpeg()
      .toBuffer();
    expect((await sharp(big).metadata()).orientation).toBe(6);

    const r = await savePhoto({ itemId, actor: op, shotType: "front", data: big });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const row = await prisma.photo.findUniqueOrThrow({ where: { id: r.photoId } });
    expect(row).toMatchObject({ itemId, shotType: "front" });
    expect(row.filePath.startsWith(`photos/${itemId}/front-`)).toBe(true);
    const stored = await getPhotoStorage().get(row.filePath);
    const meta = await sharp(stored!).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
    expect(Math.max(meta.width!, meta.height!)).toBe(1600);
    // orientation 6 rotates the 3000x2000 image to portrait
    expect(meta.height!).toBeGreaterThan(meta.width!);
    await stat(path.join(dir, row.filePath));
  });

  it("does not enlarge a small photo", async () => {
    const r = await savePhoto({ itemId, actor: op, shotType: "back", data: await solid(300, 200).png().toBuffer() });
    expect(r.ok).toBe(true);
    const row = await prisma.photo.findUniqueOrThrow({ where: { itemId_shotType: { itemId, shotType: "back" } } });
    const meta = await sharp((await getPhotoStorage().get(row.filePath))!).metadata();
    expect([meta.width, meta.height]).toEqual([300, 200]);
  });

  it("replaces the row and removes the old file on retake", async () => {
    const before = await prisma.photo.findUniqueOrThrow({ where: { itemId_shotType: { itemId, shotType: "tag_label" } } }).catch(() => null);
    expect(before).toBeNull();
    const first = await savePhoto({ itemId, actor: op, shotType: "tag_label", data: await solid(100, 100).jpeg().toBuffer() });
    const oldRow = await prisma.photo.findUniqueOrThrow({ where: { itemId_shotType: { itemId, shotType: "tag_label" } } });
    const second = await savePhoto({ itemId, actor: op, shotType: "tag_label", data: await solid(120, 100).jpeg().toBuffer() });
    expect(first.ok && second.ok).toBe(true);
    expect(first.ok && second.ok && first.photoId !== second.photoId).toBe(true);
    const rows = await prisma.photo.findMany({ where: { itemId, shotType: "tag_label" } });
    expect(rows).toHaveLength(1);
    expect(rows[0].filePath).not.toBe(oldRow.filePath);
    expect(await exists(oldRow.filePath)).toBe(false);
    expect(await exists(rows[0].filePath)).toBe(true);
  });

  it("refuses a non-image, an unknown shot and an oversize file", async () => {
    expect(await savePhoto({ itemId, actor: op, shotType: "flaw", data: Buffer.from("not an image") })).toEqual({ ok: false, error: NOT_A_PHOTO });
    expect(await savePhoto({ itemId, actor: op, shotType: "flaw", data: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='5' height='5'/>") })).toEqual({ ok: false, error: NOT_A_PHOTO });
    expect(await savePhoto({ itemId, actor: op, shotType: "side", data: await solid(10, 10).jpeg().toBuffer() })).toMatchObject({ ok: false, error: "Unknown photo type." });
    expect(await savePhoto({ itemId, actor: op, shotType: "flaw", data: Buffer.alloc(MAX_PHOTO_BYTES + 1) })).toMatchObject({ ok: false });
    expect(await prisma.photo.count({ where: { itemId, shotType: "flaw" } })).toBe(0);
  });

  it("refuses another operator and a merchant user", async () => {
    const data = await solid(10, 10).jpeg().toBuffer();
    expect((await savePhoto({ itemId, actor: otherOp, shotType: "flaw", data })).ok).toBe(false);
    expect((await savePhoto({ itemId, actor: merchantUser, shotType: "flaw", data })).ok).toBe(false);
    expect(await prisma.photo.count({ where: { itemId, shotType: "flaw" } })).toBe(0);
  });

  it("lets an admin add a photo", async () => {
    const r = await savePhoto({ itemId, actor: admin, shotType: "flaw", data: await solid(10, 10).jpeg().toBuffer() });
    expect(r.ok).toBe(true);
  });

  it("refuses a saved item", async () => {
    const saved = await prisma.item.create({ data: { merchantId, operatorId: op.id, status: "SAVED" } });
    const r = await savePhoto({ itemId: saved.id, actor: op, shotType: "front", data: await solid(10, 10).jpeg().toBuffer() });
    expect(r).toEqual({ ok: false, error: "This item is already saved." });
  });

  it("keeps one row and one object when the same shot is uploaded twice at once", async () => {
    const item = await prisma.item.create({ data: { merchantId, operatorId: op.id } });
    const data = await solid(400, 300).jpeg().toBuffer();
    const results = await Promise.all([
      savePhoto({ itemId: item.id, actor: op, shotType: "front", data }),
      savePhoto({ itemId: item.id, actor: op, shotType: "front", data }),
    ]);
    expect(results.every((r) => r.ok)).toBe(true);
    const rows = await prisma.photo.findMany({ where: { itemId: item.id, shotType: "front" } });
    expect(rows).toHaveLength(1);
    expect(await exists(rows[0].filePath)).toBe(true);
  });
});

describe("readPhoto", () => {
  it("allows admin and owner; the own-merchant user only once the item is saved; hides it from others", async () => {
    const row = await prisma.photo.findUniqueOrThrow({ where: { itemId_shotType: { itemId, shotType: "front" } } });
    for (const actor of [admin, op]) {
      const r = await readPhoto({ photoId: row.id, actor });
      expect(r?.contentType).toBe("image/jpeg");
      expect((await sharp(r!.data).metadata()).format).toBe("jpeg");
    }
    expect(await readPhoto({ photoId: row.id, actor: merchantUser })).toBeNull();
    expect(await readPhoto({ photoId: row.id, actor: otherOp })).toBeNull();
    await prisma.item.update({ where: { id: itemId }, data: { status: "SAVED" } });
    const r = await readPhoto({ photoId: row.id, actor: merchantUser });
    expect((await sharp(r!.data).metadata()).format).toBe("jpeg");
    // An operator in scope of the merchant may read a saved photo whoever saved it (companies are tested in saved-items.test.ts).
    expect((await readPhoto({ photoId: row.id, actor: otherOp }))?.contentType).toBe("image/jpeg");
    expect(await readPhoto({ photoId: row.id, actor: otherMerchantUser })).toBeNull();
  });

  it("returns null for a missing photo or a missing file", async () => {
    expect(await readPhoto({ photoId: "nope", actor: admin })).toBeNull();
    const row = await prisma.photo.findUniqueOrThrow({ where: { itemId_shotType: { itemId, shotType: "front" } } });
    await getPhotoStorage().delete(row.filePath);
    expect(await readPhoto({ photoId: row.id, actor: admin })).toBeNull();
  });
});
