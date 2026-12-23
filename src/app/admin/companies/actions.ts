"use server";

import { revalidatePath } from "next/cache";
import { canManageCompany } from "@/lib/access";
import { redirect } from "next/navigation";
import { createCompany, deleteCompanyAs } from "@/lib/companies";
import { requireRole } from "@/lib/session";
import { createUserAs } from "@/lib/users";

export type ActionState = { ok: true; message: string } | { ok: false; error: string } | null;

export async function createCompanyAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("ADMIN");
  const result = await createCompany(user, { name: String(formData.get("name") ?? "") });
  if (!result.ok) return result;
  revalidatePath("/admin/companies");
  return { ok: true, message: "Company created" };
}

export async function createCompanyAdminAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("ADMIN");
  const companyId = String(formData.get("companyId") ?? "");
  if (!companyId || !canManageCompany(user, companyId)) return { ok: false, error: "Company not found" };

  const result = await createUserAs(user, {
    email: String(formData.get("email") ?? ""),
    name: String(formData.get("name") ?? ""),
    role: "MERCHANT_ADMIN",
    companyId,
    merchantId: null,
    password: String(formData.get("password") ?? ""),
  });
  if (!result.ok) return result;
  revalidatePath(`/admin/companies/${companyId}`);
  revalidatePath("/admin/companies");
  return { ok: true, message: "Merchant admin created" };
}

export async function deleteCompanyAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("ADMIN");
  const result = await deleteCompanyAs(user, String(formData.get("id") ?? ""));
  if (!result.ok) return result;
  revalidatePath("/admin/companies");
  redirect("/admin/companies");
}
