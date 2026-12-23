"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { importCatalogAs } from "@/lib/catalog/import";
import { requireRole } from "@/lib/session";

export type UploadError = { row: number; column?: string; message: string };

export type UploadState =
  | { ok: true; added: number; updated: number; deactivated: number; total: number }
  | { ok: false; error: string; errors?: UploadError[] }
  | null;

const MAX_BYTES = 4 * 1024 * 1024;

const idSchema = z.string().min(1);

export async function uploadCatalog(_prev: UploadState, formData: FormData): Promise<UploadState> {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");

  const id = idSchema.safeParse(formData.get("merchantId"));
  if (!id.success) return { ok: false, error: "Merchant is missing" };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a CSV file to upload" };
  if (!file.name.toLowerCase().endsWith(".csv")) return { ok: false, error: "The file must have a .csv extension" };
  if (file.size > MAX_BYTES) return { ok: false, error: "The file is larger than 4 MB" };

  const text = new TextDecoder("utf-8").decode(await file.arrayBuffer());
  const result = await importCatalogAs(user, id.data, text);
  if (!result.ok) return { ok: false, error: "The file has errors. Nothing was saved.", errors: result.errors };

  revalidatePath(`/admin/merchants/${id.data}/products`);
  revalidatePath("/admin/merchants");
  const { added, updated, deactivated, total } = result;
  return { ok: true, added, updated, deactivated, total };
}
