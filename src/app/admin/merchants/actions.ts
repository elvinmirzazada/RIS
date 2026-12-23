"use server";

import { revalidatePath } from "next/cache";
import { GRADES } from "@/lib/grades";
import { canManageCompany } from "@/lib/access";
import { redirect } from "next/navigation";
import { createMerchantAs, deleteMerchantAs, updateMerchantAs } from "@/lib/merchants";
import { requireRole } from "@/lib/session";

export type ActionState = { ok: true; message: string } | { ok: false; error: string } | null;

export async function createMerchant(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");

  const companyId = String(formData.get("companyId") ?? "") || null;
  if (companyId && !canManageCompany(user, companyId)) return { ok: false, error: "Company not found" };

  const result = await createMerchantAs(user, {
    name: String(formData.get("name") ?? ""),
    tier: String(formData.get("tier") ?? ""),
    companyId,
  });
  if (!result.ok) return result;

  revalidatePath("/admin/merchants");
  return { ok: true, message: "Merchant created" };
}

export async function updateMerchant(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");

  const id = String(formData.get("id") ?? "");
  if (!id) return { ok: false, error: "Merchant not found" };
  const result = await updateMerchantAs(user, id, {
    name: String(formData.get("name") ?? ""),
    tier: String(formData.get("tier") ?? ""),
    gradeActions: Object.fromEntries(GRADES.map((g) => [g, String(formData.get(`action_${g}`) ?? "")])),
  });
  if (!result.ok) return result;

  revalidatePath("/admin/merchants");
  revalidatePath(`/admin/merchants/${id}`);
  return { ok: true, message: "Saved" };
}

export async function deleteMerchant(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");
  const result = await deleteMerchantAs(user, String(formData.get("id") ?? ""));
  if (!result.ok) return result;
  revalidatePath("/admin/merchants");
  redirect("/admin/merchants");
}
