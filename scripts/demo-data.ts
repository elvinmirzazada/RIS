// Fills the local database with a small, believable demo world, or removes it again.
//   pnpm db:demo          remove any demo data, then create it
//   pnpm db:demo:remove   remove it
// Demo data is recognised by the company names in DEMO_COMPANY_NAMES and the email domain demo.test.
import "dotenv/config";
import { mkdir, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ItemStatus, Role } from "@/generated/prisma/client";
import { type Actor } from "@/lib/access";
import { parseCatalogCsv } from "@/lib/catalog/parse";
import { importCatalogAs } from "@/lib/catalog/import";
import { FLAW_TYPES, buildChecklist, validateAnswers } from "@/lib/checklist";
import { createCompany } from "@/lib/companies";
import { prisma } from "@/lib/db";
import { createCheckedItem, createUnidentifiedItem, finalizeItem } from "@/lib/items";
import { createMerchantAs, updateMerchantAs } from "@/lib/merchants";
import { savePhoto } from "@/lib/photos/photos";
import { requiredShots } from "@/lib/photos/shots";
import { getPhotoStorage } from "@/lib/photos/storage";
import { monthRange, currentMonth } from "@/lib/time";
import { createUserAs } from "@/lib/users";
import { catalogImage, inspectionImage } from "./demo/images";
import {
  DEMO_COMPANY_NAMES,
  DEMO_EMAIL_DOMAIN,
  DEMO_MERCHANTS,
  DEMO_USERS,
  type MerchantKey,
  type ProductLite,
  applyScenario,
  buildItemPlan,
  companyKeyOf,
  isDemoEmail,
  userEmail,
} from "./demo/plan";

const ADMIN: Actor = { id: "demo-data-script", role: Role.ADMIN, merchantId: null, companyId: null };
const CSV_DIR = path.resolve(process.cwd(), "samples/demo");
const CSV_ORIGIN = "http://localhost:3000";
const IMAGE_DIR = path.resolve(process.cwd(), "public/demo");

function fail(message: string): never {
  throw new Error(message);
}

function origin(): string {
  const url = process.env.BETTER_AUTH_URL?.trim();
  if (!url) fail("BETTER_AUTH_URL is not set in .env; the catalog photo links are built from it.");
  return new URL(url).origin;
}

function password(): string {
  const value = process.env.DEMO_USER_PASSWORD;
  if (!value || value.length < 12) fail("DEMO_USER_PASSWORD must be set in .env and be at least 12 characters long.");
  return value;
}

function storageRoot(): string {
  return process.env.PHOTO_STORAGE_DIR || path.resolve(process.cwd(), "storage");
}

async function demoScope() {
  const companies = await prisma.company.findMany({ where: { name: { in: [...DEMO_COMPANY_NAMES] } }, select: { id: true } });
  const companyIds = companies.map((c) => c.id);
  const merchants = await prisma.merchant.findMany({ where: { companyId: { in: companyIds } }, select: { id: true } });
  const merchantIds = merchants.map((m) => m.id);
  const candidates = await prisma.user.findMany({
    where: {
      OR: [{ email: { contains: DEMO_EMAIL_DOMAIN } }, { companyId: { in: companyIds } }, { merchantId: { in: merchantIds } }],
    },
    select: { id: true, email: true },
  });
  const users = candidates.filter((u) => isDemoEmail(u.email));
  const foreign = candidates.filter((u) => !isDemoEmail(u.email));
  return { companyIds, merchantIds, userIds: users.map((u) => u.id), foreign };
}

async function removeDemo() {
  const { companyIds, merchantIds, userIds, foreign } = await demoScope();
  if (foreign.length > 0) {
    fail(
      `Not removing anything: these users are not demo users but belong to a demo company or merchant: ${foreign
        .map((u) => u.email)
        .join(", ")}.`,
    );
  }
  const itemWhere = { OR: [{ merchantId: { in: merchantIds } }, { operatorId: { in: userIds } }] };
  const [items, photos] = await Promise.all([
    prisma.item.findMany({ where: itemWhere, select: { id: true } }),
    prisma.photo.findMany({ where: { item: itemWhere }, select: { filePath: true } }),
  ]);
  const storage = getPhotoStorage();
  for (const p of photos) await storage.delete(p.filePath);
  for (const i of items) await rmdir(path.join(storageRoot(), "photos", i.id)).catch(() => {});
  await prisma.item.deleteMany({ where: itemWhere });
  const products = await prisma.product.deleteMany({ where: { merchantId: { in: merchantIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.merchant.deleteMany({ where: { id: { in: merchantIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await rm(IMAGE_DIR, { recursive: true, force: true });
  console.log(
    `Removed demo data: ${companyIds.length} companies, ${merchantIds.length} merchants, ${products.count} products, ${userIds.length} users, ${items.length} items, ${photos.length} photos.`,
  );
}

const toActor = (u: { id: string; role: Role; merchantId: string | null; companyId: string | null }): Actor => ({
  id: u.id,
  role: u.role,
  merchantId: u.merchantId,
  companyId: u.companyId,
});

async function createDemo() {
  const pass = password();
  const appOrigin = origin();

  await removeDemo();

  const companyIds = new Map<string, string>();
  for (const name of DEMO_COMPANY_NAMES) {
    const r = await createCompany(ADMIN, { name });
    if (!r.ok) fail(`Company ${name}: ${r.error}`);
    companyIds.set(name, r.companyId);
  }

  const merchantIds = {} as Record<MerchantKey, string>;
  for (const m of DEMO_MERCHANTS) {
    const created = await createMerchantAs(ADMIN, { name: m.name, tier: m.tier, companyId: companyIds.get(m.company) });
    if (!created.ok) fail(`Merchant ${m.name}: ${created.error}`);
    const updated = await updateMerchantAs(ADMIN, created.merchantId, { name: m.name, tier: m.tier, gradeActions: m.actions });
    if (!updated.ok) fail(`Merchant ${m.name}: ${updated.error}`);
    merchantIds[m.key] = created.merchantId;
  }

  await mkdir(path.join(IMAGE_DIR, "catalog"), { recursive: true });
  const written = new Set<string>();
  for (const m of DEMO_MERCHANTS) {
    const raw = (await readFile(path.join(CSV_DIR, m.csv), "utf8")).split(CSV_ORIGIN).join(appOrigin);
    const parsed = parseCatalogCsv(raw);
    if (parsed.errors.length > 0) fail(`${m.csv}: ${parsed.errors[0].message}`);
    for (const row of parsed.rows) {
      const file = new URL(row.photoLinks[0]).pathname.split("/").pop()!;
      if (written.has(file)) continue;
      written.add(file);
      await writeFile(path.join(IMAGE_DIR, "catalog", file), await catalogImage(row.title, row.colour));
    }
    const first = await importCatalogAs(ADMIN, merchantIds[m.key], raw);
    if (!first.ok) fail(`${m.csv}: ${first.errors[0].message}`);
    if (m.inactiveSkus.length > 0) {
      const keep = raw
        .split("\n")
        .filter((line, i) => i === 0 || !m.inactiveSkus.some((sku) => line.startsWith(`${sku},`)))
        .join("\n");
      const second = await importCatalogAs(ADMIN, merchantIds[m.key], keep);
      if (!second.ok) fail(`${m.csv}: ${second.errors[0].message}`);
    }
  }

  const userIds = new Map<string, string>();
  for (const u of DEMO_USERS) {
    const r = await createUserAs(ADMIN, {
      email: u.email,
      name: u.name,
      role: u.role,
      password: pass,
      companyId: u.company ? companyIds.get(u.company) : null,
      merchantId: u.merchant ? merchantIds[u.merchant] : null,
    });
    if (!r.ok) fail(`User ${u.email}: ${r.error}`);
    userIds.set(u.email, r.userId);
  }
  const actorOf = async (email: string) =>
    toActor((await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true, role: true, merchantId: true, companyId: true } })));

  const productRows = await prisma.product.findMany({
    where: { merchantId: { in: Object.values(merchantIds) }, active: true },
    orderBy: [{ sku: "asc" }],
  });
  const productIdBySku = new Map(productRows.map((p) => [`${p.merchantId}:${p.sku}`, p.id]));
  const catalogs = {} as Record<MerchantKey, ProductLite[]>;
  for (const m of DEMO_MERCHANTS) {
    catalogs[m.key] = productRows
      .filter((p) => p.merchantId === merchantIds[m.key])
      .map((p) => ({
        sku: p.sku,
        title: p.title,
        size: p.size,
        colour: p.colour,
        expectedParts: Array.isArray(p.expectedParts) ? (p.expectedParts as string[]) : [],
      }));
  }
  const idOf = (m: MerchantKey, p: ProductLite) => productIdBySku.get(`${merchantIds[m]}:${p.sku}`)!;

  const flawLabel = (flaws: string[]) => flaws.map((f) => FLAW_TYPES.find((t) => t.value === f)?.label ?? f).join(", ");
  let photoCount = 0;

  async function addPhotos(itemId: string, actor: Actor, shots: string[], product: ProductLite | null, flaws: string[]) {
    for (const shot of shots) {
      const data = await inspectionImage({
        shot,
        sku: product?.sku ?? "UNIDENTIFIED",
        title: product?.title ?? "Unidentified garment",
        colour: product?.colour ?? null,
        flaw: shot === "flaw" ? flawLabel(flaws) : undefined,
      });
      const r = await savePhoto({ itemId, actor, shotType: shot, data });
      if (!r.ok) fail(`Photo ${shot}: ${r.error}`);
      photoCount++;
    }
  }

  const now = new Date();
  const plan = buildItemPlan({ now, monthStart: monthRange(currentMonth()).gte, catalogs });
  const saved: Record<string, number> = {};
  for (const item of plan) {
    const operator = await actorOf(userEmail(companyKeyOf(item.merchant), item.userKey));
    const created = item.product
      ? await createCheckedItem({
          operatorId: operator.id,
          productId: idOf(item.merchant, item.product),
          answers: item.answers,
          flaws: item.flaws,
          note: item.note ?? undefined,
          orderNumber: item.orderNumber ?? undefined,
        })
      : await createUnidentifiedItem({ operatorId: operator.id, merchantId: merchantIds[item.merchant], note: item.note ?? "" });
    if (!created.ok) fail(`Item: ${created.error}`);
    const shots = item.product ? item.shots : ["front", "back"];
    await addPhotos(created.itemId, operator, shots, item.product, item.flaws);
    const done = await finalizeItem({ itemId: created.itemId, actor: operator });
    if (!done.ok) fail(`Finalise: ${done.error}`);
    if (done.grade !== item.grade) fail(`Planned grade ${item.grade} but got ${done.grade} for ${item.product?.sku ?? "unidentified"}`);
    await prisma.item.update({ where: { id: created.itemId }, data: { scannedAt: item.scannedAt, savedAt: item.savedAt } });
    await prisma.photo.updateMany({ where: { itemId: created.itemId }, data: { takenAt: item.scannedAt } });
    saved[item.grade] = (saved[item.grade] ?? 0) + 1;
  }

  await createInProgress({ catalogs, idOf, addPhotos, actorOf });

  await summary(saved, photoCount, companyIds.size, Object.keys(merchantIds).length, productRows.length);
}

async function createInProgress(ctx: {
  catalogs: Record<MerchantKey, ProductLite[]>;
  idOf: (m: MerchantKey, p: ProductLite) => string;
  addPhotos: (itemId: string, actor: Actor, shots: string[], product: ProductLite | null, flaws: string[]) => Promise<void>;
  actorOf: (email: string) => Promise<Actor>;
}) {
  const operator = await ctx.actorOf(userEmail("nordic", "bench"));
  const products = ctx.catalogs.tallinn;
  const specs = [
    { product: products.find((p) => p.sku.startsWith("NO-PS"))!, scenario: "A" as const, photos: 0 },
    { product: products.find((p) => p.sku.startsWith("NO-SW"))!, scenario: "B_TAGS" as const, photos: 2 },
    { product: products.find((p) => p.sku.startsWith("NO-RP"))!, scenario: "B_MINOR" as const, photos: 99 },
  ];
  for (const spec of specs) {
    const { answers, flaws } = applyScenario(spec.scenario, spec.product, 1);
    const created = await createCheckedItem({
      operatorId: operator.id,
      productId: ctx.idOf("tallinn", spec.product),
      answers,
      flaws,
      orderNumber: spec.photos === 99 ? "ORD-77123" : undefined,
    });
    if (!created.ok) fail(`In-progress item: ${created.error}`);
    const validated = validateAnswers(buildChecklist(spec.product), answers, flaws);
    if (!validated.ok) fail(validated.error);
    const shots = requiredShots({ hasProduct: true, answers: validated.answers }).slice(0, spec.photos);
    await ctx.addPhotos(created.itemId, operator, shots, spec.product, flaws);
  }
}

async function summary(
  saved: Record<string, number>,
  photosSaved: number,
  companies: number,
  merchantCount: number,
  products: number,
) {
  const scope = await demoScope();
  const [users, savedItems, inProgress, photos, inactive, unidentified] = await Promise.all([
    prisma.user.count({ where: { id: { in: scope.userIds } } }),
    prisma.item.count({ where: { merchantId: { in: scope.merchantIds }, status: ItemStatus.SAVED } }),
    prisma.item.count({ where: { merchantId: { in: scope.merchantIds }, status: ItemStatus.IN_PROGRESS } }),
    prisma.photo.count({ where: { item: { merchantId: { in: scope.merchantIds } } } }),
    prisma.product.count({ where: { merchantId: { in: scope.merchantIds }, active: false } }),
    prisma.item.count({ where: { merchantId: { in: scope.merchantIds }, productId: null } }),
  ]);
  const perMerchant = await prisma.item.groupBy({ by: ["merchantId"], where: { merchantId: { in: scope.merchantIds }, status: ItemStatus.SAVED }, _count: { _all: true } });
  console.log("\nDemo data created");
  console.log(`  companies: ${companies}, merchants: ${merchantCount}, products: ${products + inactive} (${inactive} inactive), users: ${users}`);
  console.log(`  saved items: ${savedItems} (${Object.entries(saved).sort().map(([g, n]) => `${g}: ${n}`).join(", ")}; ${unidentified} unidentified), in progress: ${inProgress}`);
  console.log(`  saved items per merchant: ${perMerchant.map((p) => p._count._all).join(", ")}; photos: ${photos} (${photosSaved} written this run)`);
  console.log("\nDemo users (password: the value of DEMO_USER_PASSWORD in .env)");
  const merchantRows = await prisma.merchant.findMany({ where: { id: { in: scope.merchantIds } }, select: { id: true, name: true } });
  const users2 = await prisma.user.findMany({
    where: { id: { in: scope.userIds } },
    orderBy: { email: "asc" },
    select: { email: true, role: true, merchantId: true, company: { select: { name: true } } },
  });
  for (const u of users2) {
    const where = u.company?.name ?? merchantRows.find((m) => m.id === u.merchantId)?.name ?? "no company";
    console.log(`  ${u.email.padEnd(36)} ${u.role.padEnd(15)} ${where}`);
  }
}

// The demo world belongs on a developer machine: its catalog links point at http://localhost:3000, its users share one
// password and the public/demo images are not deployed. Against a hosted database it only runs when asked to.
function refuseHostedDatabase() {
  const host = new URL(process.env.DATABASE_URL ?? "mysql://localhost").hostname;
  if (["localhost", "127.0.0.1", "::1"].includes(host) || process.env.DEMO_ALLOW_REMOTE === "yes") return;
  throw new Error("DATABASE_URL does not point at this machine. Demo data is for local development; set DEMO_ALLOW_REMOTE=yes to run it anyway.");
}

async function main() {
  refuseHostedDatabase();
  if (process.argv.includes("--remove")) await removeDemo();
  else await createDemo();
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
