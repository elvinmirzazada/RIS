import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ItemStatus, Role } from "@/generated/prisma/client";
import { type Actor, canViewSavedItem } from "@/lib/access";
import { prisma } from "@/lib/db";
import { countSavedToday, getItemProgress, getSavedItemLabel, listSavedItems } from "@/lib/items";
import { readPhoto } from "@/lib/photos/photos";
import { getPhotoStorage } from "@/lib/photos/storage";
import { cleanupTag, createTestCompany, createTestMerchant, newTestTag } from "@/lib/test-helpers";

const tag = newTestTag();
const GA = { A: "a", B: "b", C: "c", D: "d", X: "x" };
const DAY = 86_400_000;
let dir: string;
let mA: string;
let mA2: string;
let mB: string;
let opA1: Actor;
let opA2: Actor;
let opB: Actor;
let maA: Actor;
let viewerA: Actor;
let admin: Actor;
let todayItem: string;
let oldItem: string;
let otherOpItem: string;
let progressItem: string;
let otherCompanyItem: string;
let otherCompanyPhoto: string;
let todayPhoto: string;
let progressPhoto: string;

async function makeUser(label: string, role: Role, extra: { merchantId?: string; companyId?: string } = {}): Promise<Actor> {
  const u = await prisma.user.create({
    data: { email: `${label}-${tag}@example.test`, name: label, role, merchantId: extra.merchantId ?? null, companyId: extra.companyId ?? null },
  });
  return { id: u.id, role, merchantId: u.merchantId, companyId: u.companyId };
}

async function makeItem(merchantId: string, operatorId: string, status: ItemStatus, savedAt: Date | null) {
  const item = await prisma.item.create({
    data: { merchantId, operatorId, status, savedAt, grade: status === ItemStatus.SAVED ? "B" : null },
  });
  const key = `photos/${item.id}/front-test.jpg`;
  await getPhotoStorage().put(key, Buffer.from("jpeg"));
  const photo = await prisma.photo.create({ data: { itemId: item.id, shotType: "front", filePath: key } });
  return { id: item.id, photoId: photo.id };
}

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "ris-saved-"));
  process.env.PHOTO_STORAGE_DIR = dir;
  const coA = (await createTestCompany(`Saved A ${tag}`)).id;
  const coB = (await createTestCompany(`Saved B ${tag}`)).id;
  mA = (await createTestMerchant({ name: `SA1 ${tag}`, gradeActions: GA, companyId: coA })).id;
  mA2 = (await createTestMerchant({ name: `SA2 ${tag}`, gradeActions: GA, companyId: coA })).id;
  mB = (await createTestMerchant({ name: `SB ${tag}`, gradeActions: GA, companyId: coB })).id;
  opA1 = await makeUser("opA1", Role.OPERATOR, { companyId: coA });
  opA2 = await makeUser("opA2", Role.OPERATOR, { companyId: coA });
  opB = await makeUser("opB", Role.OPERATOR, { companyId: coB });
  maA = await makeUser("maA", Role.MERCHANT_ADMIN, { companyId: coA });
  viewerA = await makeUser("viewA", Role.MERCHANT, { merchantId: mA });
  admin = { id: "platform", role: Role.ADMIN, merchantId: null, companyId: null };

  const now = new Date();
  const t = await makeItem(mA, opA1.id, ItemStatus.SAVED, now);
  todayItem = t.id;
  todayPhoto = t.photoId;
  oldItem = (await makeItem(mA, opA1.id, ItemStatus.SAVED, new Date(now.getTime() - 20 * DAY))).id;
  otherOpItem = (await makeItem(mA, opA2.id, ItemStatus.SAVED, new Date(now.getTime() - 1000))).id;
  const p = await makeItem(mA, opA1.id, ItemStatus.IN_PROGRESS, null);
  progressItem = p.id;
  progressPhoto = p.photoId;
  const o = await makeItem(mB, opB.id, ItemStatus.SAVED, now);
  otherCompanyItem = o.id;
  otherCompanyPhoto = o.photoId;
  await makeItem(mA2, opA1.id, ItemStatus.SAVED, now);
});

afterAll(async () => {
  await cleanupTag(tag);
  await rm(dir, { recursive: true, force: true });
  await prisma.$disconnect();
});

describe("listSavedItems", () => {
  it("lists saved items of the merchant by every operator, newest first, with the operator's name", async () => {
    const r = await listSavedItems({ actor: opA2, merchantId: mA, period: "all" });
    expect(r!.items.map((i) => i.id)).toEqual([todayItem, otherOpItem, oldItem]);
    expect(r!.total).toBe(3);
    expect(r!.gradeCounts.B).toBe(3);
    expect(r!.items[0].operatorName).toBe("opA1");
    expect(r!.items[0].thumbnailPhotoId).toBe(todayPhoto);
  });

  it("filters by period and by 'only mine', and leaves out items in progress", async () => {
    const today = await listSavedItems({ actor: opA2, merchantId: mA, period: "today" });
    expect(today!.items.map((i) => i.id)).not.toContain(oldItem);
    expect(today!.items.map((i) => i.id)).not.toContain(progressItem);
    const week = await listSavedItems({ actor: opA2, merchantId: mA, period: "week" });
    expect(week!.items.map((i) => i.id)).not.toContain(oldItem);
    const mine = await listSavedItems({ actor: opA2, merchantId: mA, period: "all", onlyMine: true });
    expect(mine!.items.map((i) => i.id)).toEqual([otherOpItem]);
    const yesterday = await listSavedItems({ actor: opA2, merchantId: mA, period: "yesterday" });
    expect(yesterday!.items.map((i) => i.id)).not.toContain(todayItem);
  });

  it("paginates", async () => {
    const r = await listSavedItems({ actor: opA1, merchantId: mA, period: "all", pageSize: 2, page: 2 });
    expect(r!.total).toBe(3);
    expect(r!.items.map((i) => i.id)).toEqual([oldItem]);
  });

  it("refuses a merchant of another company, and never shows other companies' items", async () => {
    expect(await listSavedItems({ actor: opA1, merchantId: mB, period: "all" })).toBeNull();
    expect(await listSavedItems({ actor: maA, merchantId: mB, period: "all" })).toBeNull();
    expect(await listSavedItems({ actor: opB, merchantId: mA, period: "all" })).toBeNull();
    expect(await listSavedItems({ actor: viewerA, merchantId: mA, period: "all" })).toBeNull();
    expect(await countSavedToday(opA1, mB)).toBeNull();
    const own = await listSavedItems({ actor: opA1, merchantId: mA2, period: "all" });
    expect(own!.items.map((i) => i.id)).not.toContain(otherCompanyItem);
  });

  it("lets a merchant admin and the platform admin list their merchants", async () => {
    expect((await listSavedItems({ actor: maA, merchantId: mA, period: "all" }))!.total).toBe(3);
    expect((await listSavedItems({ actor: admin, merchantId: mB, period: "all" }))!.total).toBe(1);
  });
});

describe("read access to saved items (canViewSavedItem)", () => {
  it("lets an operator of the company view and read a colleague's saved item and its photos", async () => {
    expect(await getItemProgress({ itemId: todayItem, actor: opA2 })).not.toBeNull();
    expect(await getItemProgress({ itemId: todayItem, actor: maA })).not.toBeNull();
    expect(await readPhoto({ photoId: todayPhoto, actor: opA2 })).not.toBeNull();
    expect(await getSavedItemLabel(opA2, todayItem)).toBe("Unidentified garment");
  });

  it("refuses another company's operator on the item page, the photo and the label", async () => {
    expect(await getItemProgress({ itemId: todayItem, actor: opB })).toBeNull();
    expect(await readPhoto({ photoId: todayPhoto, actor: opB })).toBeNull();
    expect(await getSavedItemLabel(opB, todayItem)).toBeNull();
    expect(await getItemProgress({ itemId: otherCompanyItem, actor: opA1 })).toBeNull();
    expect(await readPhoto({ photoId: otherCompanyPhoto, actor: opA1 })).toBeNull();
    expect(await readPhoto({ photoId: otherCompanyPhoto, actor: maA })).toBeNull();
    expect(await getSavedItemLabel(opA1, otherCompanyItem)).toBeNull();
  });

  it("keeps an item in progress private to its operator", async () => {
    expect(await getItemProgress({ itemId: progressItem, actor: opA2 })).toBeNull();
    expect(await readPhoto({ photoId: progressPhoto, actor: opA2 })).toBeNull();
    expect(await getItemProgress({ itemId: progressItem, actor: opA1 })).not.toBeNull();
    expect(await canViewSavedItem(opA2, { status: ItemStatus.IN_PROGRESS, merchantId: mA })).toBe(false);
  });

  it("does not give a viewer the scan-area read path", async () => {
    expect(await canViewSavedItem(viewerA, { status: ItemStatus.SAVED, merchantId: mA })).toBe(false);
  });
});
