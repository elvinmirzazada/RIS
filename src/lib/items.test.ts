import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import "dotenv/config";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { createTestMerchant, cleanupTag, newTestTag } from "@/lib/test-helpers";
import { DEFAULT_GRADE_ACTIONS } from "@/lib/grades";
import { savePhoto } from "@/lib/photos/photos";
import { getPhotoStorage } from "@/lib/photos/storage";
import { buildChecklist } from "@/lib/checklist";
import { createUser } from "@/lib/users";
import {
  createCheckedItem,
  createUnidentifiedItem,
  discardItem,
  finalizeItem,
  getItemDetails,
  getItemProgress,
  listInProgressItems,
  type Actor,
} from "./items";

const tag = newTestTag();
let merchantId: string;
let productId: string;
let operatorId: string;
let otherOperatorId: string;
let merchantUserId: string;

const checklist = () => buildChecklist({ size: "M", colour: "Red", expectedParts: ["belt"] });
const fullAnswers = () => Object.fromEntries(checklist().map((c) => [c.name, c.options[0].value]));

async function user(label: string, role: "OPERATOR" | "MERCHANT", withMerchant = false) {
  const r = await createUser({
    email: `${label}-${tag}@example.test`,
    name: `${label} ${tag}`,
    role,
    merchantId: withMerchant ? merchantId : undefined,
    password: randomBytes(18).toString("base64url"),
  });
  if (!r.ok) throw new Error(r.error);
  return r.userId;
}

beforeAll(async () => {
  merchantId = (await createTestMerchant({ name: `Items ${tag}`, gradeActions: {} })).id;
  productId = (
    await prisma.product.create({
      data: { merchantId, sku: `I-${tag}`, title: `Item product ${tag}`, size: "M", colour: "Red", photoLinks: [], expectedParts: ["belt"] },
    })
  ).id;
  operatorId = await user("op", "OPERATOR");
  otherOperatorId = await user("op2", "OPERATOR");
  merchantUserId = await user("mu", "MERCHANT", true);
});

afterAll(async () => {
  await cleanupTag(tag);
  await prisma.$disconnect();
});

describe("createCheckedItem", () => {
  it("creates the item and one answer per check, plus flaws", async () => {
    const r = await createCheckedItem({
      operatorId,
      productId,
      answers: { ...fullAnswers(), condition: "minor_flaw" },
      flaws: ["stain", "odour"],
      note: "  looks fine  ",
      orderNumber: " 1001 ",
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const item = await prisma.item.findUniqueOrThrow({ where: { id: r.itemId }, include: { answers: true } });
    expect(item).toMatchObject({ merchantId, productId, operatorId, status: "IN_PROGRESS", grade: null, note: "looks fine", orderNumber: "1001" });
    expect(item.answers).toHaveLength(checklist().length + 1);
    expect(item.answers.find((a) => a.checkName === "flaws")?.result).toBe("odour,stain");
  });

  it("records one item when the same save arrives twice at once", async () => {
    const input = { operatorId: otherOperatorId, productId, answers: fullAnswers(), flaws: [], note: "double" };
    const [a, b] = await Promise.all([createCheckedItem(input), createCheckedItem(input)]);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.itemId).toBe(b.itemId);
    expect(await prisma.item.count({ where: { operatorId: otherOperatorId, note: "double" } })).toBe(1);
    expect(await prisma.answer.count({ where: { itemId: a.itemId } })).toBe(checklist().length);
  });

  it("creates nothing when an answer is missing", async () => {
    const before = await prisma.item.count({ where: { merchantId } });
    const answers = fullAnswers();
    delete answers.tags;
    const r = await createCheckedItem({ operatorId, productId, answers, flaws: [] });
    expect(r).toMatchObject({ ok: false, missing: ["tags"] });
    expect(await prisma.item.count({ where: { merchantId } })).toBe(before);
  });

  it("refuses an unknown product", async () => {
    const r = await createCheckedItem({ operatorId, productId: "nope", answers: fullAnswers(), flaws: [] });
    expect(r.ok).toBe(false);
  });

  it("refuses a merchant user and an unknown user", async () => {
    expect((await createCheckedItem({ operatorId: merchantUserId, productId, answers: fullAnswers(), flaws: [] })).ok).toBe(false);
    expect((await createCheckedItem({ operatorId: "nope", productId, answers: fullAnswers(), flaws: [] })).ok).toBe(false);
  });

  it("refuses an overlong order number", async () => {
    const r = await createCheckedItem({ operatorId, productId, answers: fullAnswers(), flaws: [], orderNumber: "x".repeat(101) });
    expect(r.ok).toBe(false);
  });
});

describe("createUnidentifiedItem", () => {
  it("creates an item without a product when a note is given", async () => {
    const r = await createUnidentifiedItem({ operatorId, merchantId, note: " no label, blue dress " });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const item = await prisma.item.findUniqueOrThrow({ where: { id: r.itemId }, include: { answers: true } });
    expect(item).toMatchObject({ productId: null, status: "IN_PROGRESS", note: "no label, blue dress" });
    expect(item.answers).toHaveLength(0);
  });

  it("records one item when the same note is saved twice at once", async () => {
    const input = { operatorId: otherOperatorId, merchantId, note: "double unidentified" };
    const [a, b] = await Promise.all([createUnidentifiedItem(input), createUnidentifiedItem(input)]);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.itemId).toBe(b.itemId);
  });

  it("refuses a blank note, an unknown merchant and a merchant user", async () => {
    expect((await createUnidentifiedItem({ operatorId, merchantId, note: "   " })).ok).toBe(false);
    expect((await createUnidentifiedItem({ operatorId, merchantId: "nope", note: "x" })).ok).toBe(false);
    expect((await createUnidentifiedItem({ operatorId: merchantUserId, merchantId, note: "x" })).ok).toBe(false);
  });
});

describe("listInProgressItems and getItemDetails", () => {
  it("lists only the operator's in-progress items, newest first", async () => {
    const mine = await prisma.item.findMany({ where: { operatorId }, select: { id: true } });
    expect(mine.length).toBeGreaterThanOrEqual(2);
    const other = await createUnidentifiedItem({ operatorId: otherOperatorId, merchantId, note: "theirs" });
    const old = await prisma.item.create({
      data: { merchantId, productId, operatorId, scannedAt: new Date("2020-01-01") },
    });
    await prisma.item.create({ data: { merchantId, operatorId, status: "SAVED", scannedAt: new Date("2021-01-01") } });

    const list = await listInProgressItems(operatorId);
    expect(list.map((i) => i.id)).not.toContain(other.ok ? other.itemId : "");
    expect(list.every((i) => i.merchantName === `Items ${tag}`)).toBe(true);
    const times = list.map((i) => i.scannedAt.getTime());
    expect(times).toEqual([...times].sort((x, y) => y - x));
    expect(list.at(-1)?.id).toBe(old.id);
    expect(list.at(-1)).toMatchObject({ productTitle: `Item product ${tag}`, sku: `I-${tag}`, size: "M", colour: "Red" });
    expect(list.find((i) => i.productTitle === null)).toMatchObject({ sku: null, size: null, colour: null });
    expect(await listInProgressItems(operatorId, 1)).toHaveLength(1);
  });

  it("returns details with answers, or null", async () => {
    const r = await createCheckedItem({ operatorId, productId, answers: fullAnswers(), flaws: [] });
    if (!r.ok) throw new Error(r.error);
    const d = await getItemDetails(r.itemId);
    expect(d?.merchant.name).toBe(`Items ${tag}`);
    expect(d?.product?.sku).toBe(`I-${tag}`);
    expect(d?.operator.name).toBe(`op ${tag}`);
    expect(d?.answers).toHaveLength(checklist().length);
    expect(await getItemDetails("nope")).toBeNull();
  });
});

describe("photos, grading and saving", () => {
  let dir: string;
  const solid = () => sharp({ create: { width: 40, height: 30, channels: 3, background: "#888" } }).jpeg().toBuffer();
  const opActor = (id: string): Actor => ({ id, role: Role.OPERATOR, merchantId: null, companyId: null });

  async function newItem(overrides: Record<string, string> = {}, flaws: string[] = []) {
    const r = await createCheckedItem({ operatorId, productId, answers: { ...fullAnswers(), ...overrides }, flaws, note: `p-${randomBytes(3).toString("hex")}` });
    if (!r.ok) throw new Error(r.error);
    return r.itemId;
  }
  async function addPhotos(itemId: string, shots: string[]) {
    for (const shotType of shots) {
      const r = await savePhoto({ itemId, actor: opActor(operatorId), shotType, data: await solid() });
      if (!r.ok) throw new Error(r.error);
    }
  }

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "ris-items-"));
    process.env.PHOTO_STORAGE_DIR = dir;
    await prisma.merchant.update({ where: { id: merchantId }, data: { gradeActions: { ...DEFAULT_GRADE_ACTIONS, A: `Restock ${tag}` } } });
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("reports progress for a fresh item, then with photos", async () => {
    const id = await newItem();
    let p = await getItemProgress({ itemId: id, actor: opActor(operatorId) });
    expect(p).toMatchObject({ photos: [], requiredShots: ["tag_label", "front", "back"], missingShots: ["tag_label", "front", "back"], grade: "A", reasons: [], action: `Restock ${tag}` });
    expect(p?.item.id).toBe(id);
    await addPhotos(id, ["back", "tag_label"]);
    p = await getItemProgress({ itemId: id, actor: opActor(operatorId) });
    expect(p?.photos.map((x) => x.shotType)).toEqual(["tag_label", "back"]);
    expect(p?.missingShots).toEqual(["front"]);
  });

  it("grades with reasons, adds the flaw shot, and falls back to default actions", async () => {
    const id = await newItem({ condition: "minor_flaw", tags: "removed" }, ["stain"]);
    const p = await getItemProgress({ itemId: id, actor: opActor(operatorId) });
    expect(p).toMatchObject({ grade: "B", reasons: ["Hang tags removed", "Minor flaw"], action: DEFAULT_GRADE_ACTIONS.B });
    expect(p?.requiredShots).toEqual(["tag_label", "front", "back", "flaw"]);
    await prisma.merchant.update({ where: { id: merchantId }, data: { gradeActions: { A: "x" } } });
    expect((await getItemProgress({ itemId: id, actor: opActor(operatorId) }))?.action).toBe(DEFAULT_GRADE_ACTIONS.B);
    await prisma.merchant.update({ where: { id: merchantId }, data: { gradeActions: { ...DEFAULT_GRADE_ACTIONS, A: `Restock ${tag}` } } });
  });

  it("gives an unidentified item grade X with two required shots", async () => {
    const r = await createUnidentifiedItem({ operatorId, merchantId, note: `unid-${randomBytes(3).toString("hex")}` });
    if (!r.ok) throw new Error(r.error);
    const p = await getItemProgress({ itemId: r.itemId, actor: opActor(operatorId) });
    expect(p).toMatchObject({ grade: "X", reasons: ["No catalog match"], requiredShots: ["front", "back"], action: DEFAULT_GRADE_ACTIONS.X });
  });

  it("hides progress from other operators, merchant users and unknown items; admin can read", async () => {
    const id = await newItem();
    expect(await getItemProgress({ itemId: id, actor: opActor(otherOperatorId) })).toBeNull();
    expect(await getItemProgress({ itemId: id, actor: { id: merchantUserId, role: Role.MERCHANT, merchantId, companyId: null } })).toBeNull();
    expect(await getItemProgress({ itemId: "nope", actor: opActor(operatorId) })).toBeNull();
    expect(await getItemProgress({ itemId: id, actor: { id: "adm", role: Role.ADMIN, merchantId: null, companyId: null } })).not.toBeNull();
  });

  it("refuses to finalise with missing shots, then saves once", async () => {
    const id = await newItem();
    await addPhotos(id, ["front"]);
    expect(await finalizeItem({ itemId: id, actor: opActor(operatorId) })).toMatchObject({ ok: false, missingShots: ["tag_label", "back"] });
    expect((await prisma.item.findUniqueOrThrow({ where: { id } })).status).toBe("IN_PROGRESS");

    await addPhotos(id, ["tag_label", "back"]);
    const r = await finalizeItem({ itemId: id, actor: opActor(operatorId) });
    expect(r).toEqual({ ok: true, grade: "A", action: `Restock ${tag}` });
    const saved = await prisma.item.findUniqueOrThrow({ where: { id } });
    expect(saved).toMatchObject({ status: "SAVED", grade: "A", gradeAction: `Restock ${tag}` });
    expect(saved.savedAt).toBeInstanceOf(Date);

    const again = await finalizeItem({ itemId: id, actor: opActor(operatorId) });
    expect(again).toEqual({ ok: false, error: "This item is already saved." });
    expect((await prisma.item.findUniqueOrThrow({ where: { id } })).savedAt).toEqual(saved.savedAt);
    expect(await discardItem({ itemId: id, actor: opActor(operatorId) })).toMatchObject({ ok: false });
    expect(await getItemProgress({ itemId: id, actor: opActor(operatorId) })).not.toBeNull();
  });

  it("discards the item, answers, photo rows and files", async () => {
    const id = await newItem();
    await addPhotos(id, ["front", "back"]);
    const rows = await prisma.photo.findMany({ where: { itemId: id } });
    await getPhotoStorage().delete(rows[0].filePath); // a file already gone is not an error
    expect(await discardItem({ itemId: id, actor: opActor(operatorId) })).toEqual({ ok: true });
    expect(await prisma.item.count({ where: { id } })).toBe(0);
    expect(await prisma.answer.count({ where: { itemId: id } })).toBe(0);
    expect(await prisma.photo.count({ where: { itemId: id } })).toBe(0);
    for (const r of rows) expect(await getPhotoStorage().get(r.filePath)).toBeNull();
  });

  it("lets a second operator or a merchant user do none of it", async () => {
    const id = await newItem();
    await addPhotos(id, ["tag_label", "front", "back"]);
    for (const actor of [opActor(otherOperatorId), { id: merchantUserId, role: Role.MERCHANT, merchantId, companyId: null }]) {
      expect(await savePhoto({ itemId: id, actor, shotType: "front", data: await solid() })).toMatchObject({ ok: false });
      expect(await finalizeItem({ itemId: id, actor })).toMatchObject({ ok: false });
      expect(await discardItem({ itemId: id, actor })).toMatchObject({ ok: false });
    }
    const item = await prisma.item.findUniqueOrThrow({ where: { id } });
    expect(item.status).toBe("IN_PROGRESS");
    expect(await prisma.photo.count({ where: { itemId: id } })).toBe(3);
  });
});
