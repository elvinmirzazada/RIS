import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ItemStatus, Role } from "@/generated/prisma/client";
import { type Actor } from "@/lib/access";
import { importCatalogAs } from "@/lib/catalog/import";
import { buildChecklist } from "@/lib/checklist";
import { createCompany, getCompany, listCompanies } from "@/lib/companies";
import { prisma } from "@/lib/db";
import { createCheckedItem, createUnidentifiedItem } from "@/lib/items";
import { createMerchantAs, getMerchantFor, listMerchantsFor, updateMerchantAs } from "@/lib/merchants";
import { getPhotoStorage } from "@/lib/photos/storage";
import { readPhoto } from "@/lib/photos/photos";
import { lookupCode } from "@/lib/scan/lookup";
import { createTestCompany, createTestMerchant, cleanupTag, newTestTag } from "@/lib/test-helpers";
import { getUsage } from "@/lib/usage";
import { EMAIL_TAKEN, EMAIL_UNAVAILABLE, createUserAs, listUsersFor } from "@/lib/users";

const tag = newTestTag();
const password = randomBytes(18).toString("base64url");
const GA = { A: "a", B: "b", C: "c", D: "d", X: "x" };
let dir: string;
let coA: string;
let coB: string;
let a1: string;
let a2: string;
let b1: string;
let productA: string;
let productB: string;
let platformAdmin: Actor;
let maA: Actor;
let maB: Actor;
let opA: Actor;
let opPlatform: Actor;
let viewerA: Actor;
const createdCompanyIds: string[] = [];

const email = (l: string) => `${l}-${tag}@example.test`;

async function makeUser(label: string, role: Role, extra: { merchantId?: string; companyId?: string } = {}): Promise<Actor> {
  const created = await prisma.user.create({
    data: { email: email(label), name: label, role, merchantId: extra.merchantId ?? null, companyId: extra.companyId ?? null },
  });
  return { id: created.id, role, merchantId: created.merchantId, companyId: created.companyId };
}

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "ris-co-"));
  process.env.PHOTO_STORAGE_DIR = dir;
  coA = (await createTestCompany(`Co A ${tag}`)).id;
  coB = (await createTestCompany(`Co B ${tag}`)).id;
  a1 = (await createTestMerchant({ name: `Same ${tag}`, gradeActions: GA, companyId: coA })).id;
  a2 = (await createTestMerchant({ name: `A two ${tag}`, gradeActions: GA, companyId: coA })).id;
  b1 = (await createTestMerchant({ name: `Same ${tag}`, gradeActions: GA, companyId: coB })).id;
  const prod = (merchantId: string, sku: string) =>
    prisma.product.create({
      data: { merchantId, sku, title: `P ${sku}`, size: "M", colour: "Red", photoLinks: [], expectedParts: [] },
    });
  productA = (await prod(a1, `PA-${tag}`)).id;
  productB = (await prod(b1, `PB-${tag}`)).id;
  await prisma.product.create({
    data: { merchantId: b1, sku: `ONLYB-${tag}`, title: "only b", photoLinks: [], expectedParts: [] },
  });
  platformAdmin = { id: "platform", role: Role.ADMIN, merchantId: null, companyId: null };
  maA = await makeUser("maA", Role.MERCHANT_ADMIN, { companyId: coA });
  maB = await makeUser("maB", Role.MERCHANT_ADMIN, { companyId: coB });
  opA = await makeUser("opA", Role.OPERATOR, { companyId: coA });
  opPlatform = await makeUser("opP", Role.OPERATOR);
  viewerA = await makeUser("viewA", Role.MERCHANT, { merchantId: a1 });
});

afterAll(async () => {
  await cleanupTag(tag);
  await rm(dir, { recursive: true, force: true });
  await prisma.$disconnect();
});

describe("createUserAs", () => {
  const base = (label: string) => ({ email: email(label), name: label, password });

  it("lets a merchant admin create merchant admins and operators, forced into the own company", async () => {
    const r1 = await createUserAs(maA, { ...base("n1"), role: Role.MERCHANT_ADMIN, companyId: coB });
    const r2 = await createUserAs(maA, { ...base("n2"), role: Role.OPERATOR, companyId: coB });
    const r3 = await createUserAs(maA, { ...base("n3"), role: Role.OPERATOR });
    for (const r of [r1, r2, r3]) expect(r.ok).toBe(true);
    const rows = await prisma.user.findMany({ where: { email: { in: [email("n1"), email("n2"), email("n3")] } } });
    expect(rows).toHaveLength(3);
    for (const u of rows) expect(u.companyId).toBe(coA);
  });
  it("lets a merchant admin create a merchant admin without sending a company", async () => {
    expect(await createUserAs(maA, { ...base("n4"), role: Role.MERCHANT_ADMIN })).toMatchObject({ ok: true });
    expect((await prisma.user.findUniqueOrThrow({ where: { email: email("n4") } })).companyId).toBe(coA);
    expect(await createUserAs(maA, { ...base("n5"), role: Role.MERCHANT_ADMIN, merchantId: a1 })).toMatchObject({ ok: true });
    expect(await createUserAs(maA, { ...base("n6"), role: "nonsense" as Role })).toEqual({ ok: false, error: "Choose a role" });
  });
  it("tells a merchant admin no more about a taken email than a platform admin needs", async () => {
    const taken = { ...base("opP"), role: Role.OPERATOR };
    expect(await createUserAs(maA, taken)).toEqual({ ok: false, error: EMAIL_UNAVAILABLE });
    expect(await createUserAs(platformAdmin, taken)).toEqual({ ok: false, error: EMAIL_TAKEN });
  });
  it("lets a merchant admin create a viewer for a managed merchant only", async () => {
    expect(await createUserAs(maA, { ...base("v1"), role: Role.MERCHANT, merchantId: a2 })).toMatchObject({ ok: true });
    expect(await createUserAs(maA, { ...base("v2"), role: Role.MERCHANT, merchantId: b1 })).toEqual({
      ok: false,
      error: "Merchant not found",
    });
    expect(await prisma.user.findUnique({ where: { email: email("v2") } })).toBeNull();
  });
  it("refuses a platform admin and a user without the role rights", async () => {
    expect(await createUserAs(maA, { ...base("x1"), role: Role.ADMIN })).toMatchObject({ ok: false });
    expect(await createUserAs(opA, { ...base("x2"), role: Role.OPERATOR })).toMatchObject({ ok: false });
    expect(await createUserAs(viewerA, { ...base("x3"), role: Role.MERCHANT, merchantId: a1 })).toMatchObject({ ok: false });
    expect(await prisma.user.count({ where: { email: { in: [email("x1"), email("x2"), email("x3")] } } })).toBe(0);
  });
  it("applies the role rules", async () => {
    expect(await createUserAs(platformAdmin, { ...base("r1"), role: Role.MERCHANT_ADMIN })).toMatchObject({ ok: false });
    expect(await createUserAs(platformAdmin, { ...base("r2"), role: Role.MERCHANT_ADMIN, merchantId: a1, companyId: coA })).toMatchObject({ ok: false });
    expect(await createUserAs(platformAdmin, { ...base("r3"), role: Role.MERCHANT, merchantId: a1, companyId: coA })).toMatchObject({ ok: false });
    expect(await createUserAs(platformAdmin, { ...base("r4"), role: Role.ADMIN, companyId: coA })).toMatchObject({ ok: false });
    expect(await createUserAs(platformAdmin, { ...base("r5"), role: Role.OPERATOR, merchantId: a1 })).toMatchObject({ ok: false });
    expect(await createUserAs(platformAdmin, { ...base("r6"), role: Role.MERCHANT_ADMIN, companyId: "nope" })).toEqual({
      ok: false,
      error: "Company not found",
    });
    expect(await createUserAs(platformAdmin, { ...base("r7"), role: Role.OPERATOR, companyId: coB })).toMatchObject({ ok: true });
    expect(await createUserAs(platformAdmin, { ...base("r8"), role: Role.MERCHANT_ADMIN, companyId: coB })).toMatchObject({ ok: true });
    expect(await createUserAs(platformAdmin, { ...base("r9"), role: Role.ADMIN })).toMatchObject({ ok: true });
  });
  it("lists only users in scope", async () => {
    const emails = (await listUsersFor(maA)).map((u) => u.email);
    expect(emails).toContain(email("opA"));
    expect(emails).toContain(email("viewA"));
    expect(emails).not.toContain(email("maB"));
    expect(emails).not.toContain(email("opP"));
    expect(await listUsersFor(opA)).toEqual([]);
    expect((await listUsersFor(platformAdmin)).map((u) => u.email)).toContain(email("maB"));
  });
});

describe("merchants and companies", () => {
  it("forces a merchant admin's merchant into the own company", async () => {
    const r = await createMerchantAs(maA, { name: `New ${tag}`, tier: "CHECK", companyId: coB });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect((await prisma.merchant.findUniqueOrThrow({ where: { id: r.merchantId } })).companyId).toBe(coA);
  });
  it("allows the same name in two companies and refuses a duplicate inside one", async () => {
    expect(await createMerchantAs(maB, { name: `Twin ${tag}`, tier: "CHECK" })).toMatchObject({ ok: true });
    expect(await createMerchantAs(maA, { name: `Twin ${tag}`, tier: "PREPARE" })).toMatchObject({ ok: true });
    expect(await createMerchantAs(maA, { name: `Twin ${tag}`, tier: "CHECK" })).toMatchObject({ ok: false });
  });
  it("needs a company from a platform admin and refuses other roles", async () => {
    expect(await createMerchantAs(platformAdmin, { name: `PA ${tag}`, tier: "CHECK" })).toEqual({ ok: false, error: "Choose a company" });
    expect(await createMerchantAs(platformAdmin, { name: `PA ${tag}`, tier: "CHECK", companyId: coB })).toMatchObject({ ok: true });
    expect(await createMerchantAs(opA, { name: `Op ${tag}`, tier: "CHECK", companyId: coA })).toMatchObject({ ok: false });
  });
  it("refuses updating a merchant of another company, or a missing one, with the same message", async () => {
    const input = { name: `Renamed ${tag}`, tier: "PREPARE", gradeActions: GA };
    expect(await updateMerchantAs(maA, b1, input)).toEqual({ ok: false, error: "Merchant not found" });
    expect(await updateMerchantAs(maA, "missing", input)).toEqual({ ok: false, error: "Merchant not found" });
    expect(await updateMerchantAs(maA, a2, input)).toMatchObject({ ok: true });
    expect((await prisma.merchant.findUniqueOrThrow({ where: { id: a2 } })).tier).toBe("PREPARE");
    expect(await updateMerchantAs(maA, a2, { ...input, name: `Same ${tag}` })).toMatchObject({ ok: false });
    await updateMerchantAs(maA, a2, { ...input, name: `A two ${tag}` });
  });
  it("lists and reads only manageable merchants", async () => {
    const ids = (await listMerchantsFor(maA)).map((m) => m.id);
    expect(ids).toContain(a1);
    expect(ids).not.toContain(b1);
    expect(await listMerchantsFor(opA)).toEqual([]);
    expect(await getMerchantFor(maA, b1)).toBeNull();
    expect((await getMerchantFor(maA, a1))?.company.name).toBe(`Co A ${tag}`);
  });
  it("lets only the platform admin create and list companies", async () => {
    const r = await createCompany(platformAdmin, { name: `Fresh ${tag}` });
    expect(r.ok).toBe(true);
    if (r.ok) createdCompanyIds.push(r.companyId);
    expect(await createCompany(platformAdmin, { name: `Fresh ${tag}` })).toMatchObject({ ok: false });
    expect(await createCompany(maA, { name: `Hack ${tag}` })).toMatchObject({ ok: false });
    const rows = await listCompanies(platformAdmin);
    expect(rows.find((c) => c.id === coA)).toMatchObject({ merchantCount: expect.any(Number), userCount: expect.any(Number) });
    expect(await listCompanies(maA)).toEqual([]);
    expect(await getCompany(maA, coB)).toBeNull();
    expect((await getCompany(maA, coA))?.name).toBe(`Co A ${tag}`);
    expect((await getCompany(platformAdmin, coB))?.name).toBe(`Co B ${tag}`);
    const users = (await getCompany(maA, coA))!.users;
    expect(users.find((u) => u.email === email("viewA"))).toMatchObject({ role: "MERCHANT", merchantName: `Same ${tag}` });
    expect(users.map((u) => u.email)).toContain(email("opA"));
    expect(users.map((u) => u.email)).not.toContain(email("maB"));
  });
});

describe("catalog import", () => {
  const csv = "sku,title\nIMP-1,Shirt\n";
  it("imports for the own company and refuses another", async () => {
    expect(await importCatalogAs(maA, a2, csv)).toMatchObject({ ok: true, added: 1 });
    const refused = await importCatalogAs(maA, b1, csv);
    expect(refused).toEqual({ ok: false, errors: [{ row: 0, message: "Merchant not found" }] });
    expect(await prisma.product.count({ where: { merchantId: b1, sku: "IMP-1" } })).toBe(0);
    expect(await importCatalogAs(opA, a2, csv)).toMatchObject({ ok: false });
    expect(await importCatalogAs(platformAdmin, b1, csv)).toMatchObject({ ok: true });
  });
});

describe("lookupCode", () => {
  it("gives no hint for an inaccessible merchant and shows hints inside scope", async () => {
    const code = `ONLYB-${tag}`;
    expect(await lookupCode({ actor: opA, merchantId: a1, code })).toEqual({ kind: "none", otherMerchants: [] });
    expect(await lookupCode({ actor: maA, merchantId: b1, code })).toEqual({ kind: "none", otherMerchants: [] });
    const platform = await lookupCode({ actor: opPlatform, merchantId: a1, code });
    expect(platform).toMatchObject({ kind: "none", otherMerchants: [{ id: b1 }] });
    // a code that exists in another merchant of the same company is still hinted
    await prisma.product.create({ data: { merchantId: a2, sku: `ONLYA2-${tag}`, title: "x", photoLinks: [], expectedParts: [] } });
    expect(await lookupCode({ actor: opA, merchantId: a1, code: `ONLYA2-${tag}` })).toMatchObject({
      kind: "none",
      otherMerchants: [{ id: a2 }],
    });
    expect(await lookupCode({ actor: opA, merchantId: a1, code: `PB-${tag}` })).toEqual({ kind: "none", otherMerchants: [] });
    expect(await lookupCode({ actor: opA, merchantId: a1, code: `PA-${tag}` })).toMatchObject({ kind: "match" });
  });
});

describe("items", () => {
  const answers = () => {
    const list = buildChecklist({ size: "M", colour: "Red", expectedParts: [] });
    return Object.fromEntries(list.map((c) => [c.name, c.options[0].value]));
  };
  it("refuses a company operator for another company's product and merchant", async () => {
    expect(await createCheckedItem({ operatorId: opA.id, productId: productB, answers: answers(), flaws: [] })).toEqual({
      ok: false,
      error: "Product not found.",
    });
    expect(await createUnidentifiedItem({ operatorId: opA.id, merchantId: b1, note: "x" })).toEqual({
      ok: false,
      error: "Merchant not found.",
    });
    expect(await prisma.item.count({ where: { operatorId: opA.id } })).toBe(0);
  });
  it("allows the company operator, the platform operator and a merchant admin in scope", async () => {
    expect(await createCheckedItem({ operatorId: opA.id, productId: productA, answers: answers(), flaws: [] })).toMatchObject({ ok: true });
    expect(await createCheckedItem({ operatorId: opPlatform.id, productId: productB, answers: answers(), flaws: [], note: "p" })).toMatchObject({ ok: true });
    expect(await createUnidentifiedItem({ operatorId: maA.id, merchantId: a2, note: "ma" })).toMatchObject({ ok: true });
    expect(await createUnidentifiedItem({ operatorId: maA.id, merchantId: b1, note: "ma" })).toMatchObject({ ok: false });
  });
  it("refuses a merchant viewer", async () => {
    expect(await createUnidentifiedItem({ operatorId: viewerA.id, merchantId: a1, note: "v" })).toMatchObject({ ok: false });
  });
});

describe("usage", () => {
  it("limits rows and totals to the merchants in scope", async () => {
    const savedAt = new Date("2028-03-10T12:00:00Z");
    const save = (merchantId: string, operatorId: string) =>
      prisma.item.create({ data: { merchantId, operatorId, grade: "A", status: ItemStatus.SAVED, savedAt } });
    await save(a1, opA.id);
    await save(a1, opA.id);
    await save(b1, opPlatform.id);
    const usageA = await getUsage("2028-03", maA);
    expect(usageA.rows.map((r) => r.merchantId).sort()).toEqual(
      (await prisma.merchant.findMany({ where: { companyId: coA }, select: { id: true } })).map((m) => m.id).sort(),
    );
    expect(usageA.totals.total).toBe(2);
    const usageAll = await getUsage("2028-03", platformAdmin);
    expect(usageAll.rows.some((r) => r.merchantId === b1)).toBe(true);
    expect(usageAll.totals.total).toBeGreaterThanOrEqual(3);
    expect((await getUsage("2028-03", opA)).rows.length).toBeGreaterThan(0);
    expect((await getUsage("2028-03", { ...maA, companyId: null })).rows).toEqual([]);
  });
});

describe("readPhoto", () => {
  it("lets a merchant admin read a saved item's photo in the own company only", async () => {
    const item = await prisma.item.create({
      data: { merchantId: a1, operatorId: opA.id, grade: "A", status: ItemStatus.SAVED, savedAt: new Date() },
    });
    const key = `photos/${item.id}/front-x.jpg`;
    await getPhotoStorage().put(key, Buffer.from("jpeg"));
    const photo = await prisma.photo.create({ data: { itemId: item.id, shotType: "front", filePath: key } });
    expect(await readPhoto({ photoId: photo.id, actor: maA })).not.toBeNull();
    expect(await readPhoto({ photoId: photo.id, actor: maB })).toBeNull();
    expect(await readPhoto({ photoId: photo.id, actor: { ...maA, companyId: null } })).toBeNull();
    await prisma.item.update({ where: { id: item.id }, data: { status: ItemStatus.IN_PROGRESS } });
    expect(await readPhoto({ photoId: photo.id, actor: maA })).toBeNull();
  });
});
