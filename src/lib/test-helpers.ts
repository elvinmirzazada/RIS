import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getPhotoStorage } from "@/lib/photos/storage";

export async function createTestCompany(name: string) {
  return prisma.company.create({ data: { name } });
}

// Creates a merchant in the given company, or in a new company of the same name.
export async function createTestMerchant(
  data: Omit<Prisma.MerchantUncheckedCreateInput, "companyId"> & { companyId?: string },
) {
  const companyId = data.companyId ?? (await createTestCompany(data.name)).id;
  return prisma.merchant.create({ data: { ...data, companyId } });
}

// Deletes the merchants, then their companies once nothing else uses them.
export async function deleteTestMerchants(ids: string[]) {
  const companies = await prisma.merchant.findMany({ where: { id: { in: ids } }, select: { companyId: true } });
  await prisma.merchant.deleteMany({ where: { id: { in: ids } } });
  await prisma.company.deleteMany({
    where: { id: { in: companies.map((c) => c.companyId) }, merchants: { none: {} } },
  });
}

// Every database test names its rows with one tag that starts with TEST_TAG_PREFIX, so `pnpm test:clean`
// can find what an interrupted run left behind. Never use the prefix for anything else.
export const TEST_TAG_PREFIX = "ztest";
export const TEST_TAG_PATTERN = new RegExp(`${TEST_TAG_PREFIX}[0-9a-f]{8}`);

export function newTestTag(): string {
  return `${TEST_TAG_PREFIX}${randomBytes(4).toString("hex")}`;
}

export type TestRowMatch = {
  // Narrows the database query; the two functions decide.
  like: string;
  name: (name: string) => boolean;
  email: (email: string) => boolean;
};

export const matchTag = (tag: string): TestRowMatch => ({
  like: tag,
  name: (s) => s.includes(tag),
  email: (s) => s.includes(tag),
});

// Scratch data of a manual check: names start with the prefix, emails with "<prefix>-".
export const matchScratchPrefix = (prefix: string): TestRowMatch => ({
  like: prefix,
  name: (s) => s.toLowerCase().startsWith(prefix.toLowerCase()),
  email: (s) => s.toLowerCase().startsWith(`${prefix.toLowerCase()}-`),
});

export const matchAnyTestTag: TestRowMatch = {
  like: TEST_TAG_PREFIX,
  name: (s) => TEST_TAG_PATTERN.test(s),
  email: (s) => TEST_TAG_PATTERN.test(s),
};

export type CleanupCounts = {
  users: number;
  companies: number;
  merchants: number;
  products: number;
  items: number;
  photoFiles: number;
};

// Deletes the companies, merchants and users that match, everything inside the matched companies and merchants,
// and every item of a matched user or merchant with its answers, photo rows and photo files. It depends on no
// state from the test that made the rows, so it works after a failed setup. With dryRun it only counts.
export async function cleanupTestRows(match: TestRowMatch, options: { dryRun?: boolean } = {}): Promise<CleanupCounts> {
  const contains = { contains: match.like };
  const [companyRows, merchantRows, userRows] = await Promise.all([
    prisma.company.findMany({ where: { name: contains }, select: { id: true, name: true } }),
    prisma.merchant.findMany({ where: { name: contains }, select: { id: true, name: true } }),
    prisma.user.findMany({ where: { email: contains }, select: { id: true, email: true } }),
  ]);
  const companyIds = companyRows.filter((c) => match.name(c.name)).map((c) => c.id);
  const inCompanies = await prisma.merchant.findMany({ where: { companyId: { in: companyIds } }, select: { id: true } });
  const merchantIds = [...new Set([...merchantRows.filter((m) => match.name(m.name)).map((m) => m.id), ...inCompanies.map((m) => m.id)])];
  const matchedUsers = userRows.filter((u) => match.email(u.email)).map((u) => u.id);
  const inside = await prisma.user.findMany({
    where: { OR: [{ companyId: { in: companyIds } }, { merchantId: { in: merchantIds } }] },
    select: { id: true },
  });
  const userIds = [...new Set([...matchedUsers, ...inside.map((u) => u.id)])];

  const itemWhere = { OR: [{ operatorId: { in: userIds } }, { merchantId: { in: merchantIds } }] };
  const [items, photos, products] = await Promise.all([
    prisma.item.count({ where: itemWhere }),
    prisma.photo.findMany({ where: { item: itemWhere }, select: { filePath: true } }),
    prisma.product.count({ where: { merchantId: { in: merchantIds } } }),
  ]);
  const counts: CleanupCounts = {
    users: userIds.length,
    companies: companyIds.length,
    merchants: merchantIds.length,
    products,
    items,
    photoFiles: photos.length,
  };
  if (options.dryRun) return counts;

  const storage = getPhotoStorage();
  for (const p of photos) await storage.delete(p.filePath).catch(() => {});
  await prisma.item.deleteMany({ where: itemWhere });
  await prisma.product.deleteMany({ where: { merchantId: { in: merchantIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.merchant.deleteMany({ where: { id: { in: merchantIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  return counts;
}

export const cleanupTag = (tag: string) => cleanupTestRows(matchTag(tag));
