import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { ItemStatus, Role } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { type Actor, canManageMerchant, canViewSavedItem } from "@/lib/access";
import { canChangeItem } from "@/lib/items";
import { SHOT_TYPES } from "./shots";
import { getPhotoStorage } from "./storage";

export type { Actor };

// Vercel refuses request bodies above 4.5 MB and the browser shrinks every photo before upload, so the server accepts at most 4 MB.
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
export const MAX_PHOTO_EDGE = 1600;
const MAX_INPUT_PIXELS = 100_000_000;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp", "heif", "avif", "tiff", "gif"]);

export const NOT_A_PHOTO = "That file is not a photo.";
export const PHOTO_TOO_LARGE = "That photo is larger than 4 MB.";

async function processImage(data: Buffer): Promise<Buffer | null> {
  try {
    const meta = await sharp(data, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
    if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) return null;
    return await sharp(data, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize(MAX_PHOTO_EDGE, MAX_PHOTO_EDGE, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
  } catch {
    return null;
  }
}

export async function savePhoto(input: {
  itemId: string;
  actor: Actor;
  shotType: string;
  data: Buffer;
}): Promise<{ ok: true; photoId: string } | { ok: false; error: string }> {
  const item = await prisma.item.findUnique({
    where: { id: input.itemId },
    select: { id: true, operatorId: true, status: true },
  });
  if (!item || !canChangeItem(input.actor, item)) return { ok: false, error: "Item not found." };
  if (item.status !== ItemStatus.IN_PROGRESS) return { ok: false, error: "This item is already saved." };
  if (!SHOT_TYPES.some((s) => s.value === input.shotType)) return { ok: false, error: "Unknown photo type." };
  if (input.data.length > MAX_PHOTO_BYTES) return { ok: false, error: PHOTO_TOO_LARGE };

  const processed = await processImage(input.data);
  if (!processed) return { ok: false, error: NOT_A_PHOTO };

  const storage = getPhotoStorage();
  const key = `photos/${item.id}/${input.shotType}-${randomBytes(8).toString("hex")}.jpg`;
  await storage.put(key, processed);

  // A retake gets a new row and id, so a browser never shows a cached older image under the same URL.
  // The item row is locked so two uploads of one shot (or an upload and a save) run one after the other.
  let outcome: { ok: true; photoId: string; oldKey?: string } | { ok: false; error: string };
  try {
    outcome = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ status: string }[]>`SELECT status FROM Item WHERE id = ${item.id} FOR UPDATE`;
      if (locked.length === 0) return { ok: false as const, error: "Item not found." };
      if (locked[0].status !== ItemStatus.IN_PROGRESS) return { ok: false as const, error: "This item is already saved." };
      const existing = await tx.photo.findUnique({
        where: { itemId_shotType: { itemId: item.id, shotType: input.shotType } },
        select: { id: true, filePath: true },
      });
      if (existing) await tx.photo.delete({ where: { id: existing.id } });
      const row = await tx.photo.create({
        data: { itemId: item.id, shotType: input.shotType, filePath: key },
        select: { id: true },
      });
      return { ok: true as const, photoId: row.id, oldKey: existing?.filePath };
    }, { isolationLevel: "ReadCommitted" });
  } catch (e) {
    await storage.delete(key).catch(() => {});
    throw e;
  }
  if (!outcome.ok) {
    await storage.delete(key).catch(() => {});
    return outcome;
  }
  if (outcome.oldKey) await storage.delete(outcome.oldKey).catch(() => {});
  return { ok: true, photoId: outcome.photoId };
}

export async function readPhoto(input: {
  photoId: string;
  actor: Actor;
}): Promise<{ data: Buffer; contentType: "image/jpeg" } | null> {
  const photo = await prisma.photo.findUnique({
    where: { id: input.photoId },
    select: { filePath: true, item: { select: { operatorId: true, merchantId: true, status: true } } },
  });
  if (!photo) return null;
  const { actor } = input;
  const allowed =
    actor.role === Role.ADMIN ||
    actor.id === photo.item.operatorId ||
    (actor.role === Role.MERCHANT &&
      actor.merchantId !== null &&
      actor.merchantId === photo.item.merchantId &&
      photo.item.status === ItemStatus.SAVED) ||
    (actor.role === Role.MERCHANT_ADMIN &&
      photo.item.status === ItemStatus.SAVED &&
      (await canManageMerchant(actor, photo.item.merchantId))) ||
    (await canViewSavedItem(actor, photo.item));
  if (!allowed) return null;
  const data = await getPhotoStorage().get(photo.filePath);
  return data ? { data, contentType: "image/jpeg" } : null;
}
