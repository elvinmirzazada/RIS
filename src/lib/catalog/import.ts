import { type Actor, canManageMerchant } from "@/lib/access";
import { prisma } from "@/lib/db";
import { type CatalogError, type CatalogRow, parseCatalogCsv } from "./parse";

export type ImportResult =
  | { ok: true; added: number; updated: number; deactivated: number; total: number }
  | { ok: false; errors: CatalogError[] };

const CHUNK = 500;

function chunks<T>(list: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

type Existing = {
  id: string;
  ean: string | null;
  title: string;
  size: string | null;
  colour: string | null;
  brand: string | null;
  material: string | null;
  photoLinks: unknown;
  expectedParts: unknown;
  active: boolean;
};

function unchanged(old: Existing, row: CatalogRow): boolean {
  return (
    old.active &&
    old.ean === row.ean &&
    old.title === row.title &&
    old.size === row.size &&
    old.colour === row.colour &&
    old.brand === row.brand &&
    old.material === row.material &&
    JSON.stringify(old.photoLinks) === JSON.stringify(row.photoLinks) &&
    JSON.stringify(old.expectedParts) === JSON.stringify(row.expectedParts)
  );
}

export async function importCatalog(merchantId: string, text: string): Promise<ImportResult> {
  const parsed = parseCatalogCsv(text);
  if (parsed.errors.length > 0) return { ok: false, errors: parsed.errors };

  const merchant = await prisma.merchant.findUnique({ where: { id: merchantId }, select: { id: true } });
  if (!merchant) return { ok: false, errors: [{ row: 0, message: "Merchant not found" }] };

  const { rows } = parsed;
  const inFile = new Set(rows.map((row) => row.sku));

  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.product.findMany({ where: { merchantId } });
      const bySku = new Map(existing.map((product) => [product.sku, product]));

      const toInsert: CatalogRow[] = [];
      const toUpdate: { id: string; row: CatalogRow }[] = [];
      for (const row of rows) {
        const old = bySku.get(row.sku);
        if (!old) toInsert.push(row);
        else if (!unchanged(old, row)) toUpdate.push({ id: old.id, row });
      }
      const toDeactivate = existing.filter((p) => p.active && !inFile.has(p.sku)).map((p) => p.id);

      for (const batch of chunks(toInsert)) {
        await tx.product.createMany({
          data: batch.map((row) => ({ ...row, merchantId, active: true })),
        });
      }
      for (const batch of chunks(toUpdate, 50)) {
        await Promise.all(
          batch.map(({ id, row }) => {
            return tx.product.update({ where: { id }, data: { ...row, active: true } });
          }),
        );
      }
      for (const batch of chunks(toDeactivate)) {
        await tx.product.updateMany({ where: { id: { in: batch } }, data: { active: false } });
      }

      return {
        ok: true as const,
        added: toInsert.length,
        updated: toUpdate.length,
        deactivated: toDeactivate.length,
        total: rows.length,
      };
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
}

export async function importCatalogAs(actor: Actor, merchantId: string, text: string): Promise<ImportResult> {
  if (!(await canManageMerchant(actor, merchantId))) {
    return { ok: false, errors: [{ row: 0, message: "Merchant not found" }] };
  }
  return importCatalog(merchantId, text);
}
