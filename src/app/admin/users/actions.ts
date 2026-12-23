"use server";

import { revalidatePath } from "next/cache";
import { canManageCompany } from "@/lib/access";
import { requireRole } from "@/lib/session";
import { createUserAs, deleteUserAs, resetUserPasswordAs, setUserDisabledAs } from "@/lib/users";

export type ActionState = { ok: true; message: string } | { ok: false; error: string } | null;

export async function createUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");

  const role = String(formData.get("role"));
  const merchantId = String(formData.get("merchantId") ?? "");
  const posted = String(formData.get("companyId") ?? "") || null;
  if (posted && !canManageCompany(user, posted)) return { ok: false, error: "Company not found" };

  const result = await createUserAs(user, {
    email: String(formData.get("email") ?? ""),
    name: String(formData.get("name") ?? ""),
    role: role as "ADMIN" | "MERCHANT_ADMIN" | "OPERATOR" | "MERCHANT",
    merchantId: role === "MERCHANT" ? merchantId : null,
    companyId: role === "MERCHANT_ADMIN" || role === "OPERATOR" ? posted : null,
    password: String(formData.get("password") ?? ""),
  });
  if (!result.ok) return result;

  revalidatePath("/admin/users");
  return { ok: true, message: "User created" };
}

export async function setUserDisabledAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");
  const disabled = String(formData.get("disabled")) === "true";
  const result = await setUserDisabledAs(user, String(formData.get("userId") ?? ""), disabled);
  if (!result.ok) return result;
  revalidatePath("/admin/users");
  return { ok: true, message: disabled ? "User disabled" : "User enabled" };
}

export async function resetUserPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");
  const result = await resetUserPasswordAs(user, String(formData.get("userId") ?? ""), String(formData.get("password") ?? ""));
  if (!result.ok) return result;
  revalidatePath("/admin/users");
  return { ok: true, message: "Password changed. The user is signed out everywhere." };
}

export async function deleteUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");
  const result = await deleteUserAs(user, String(formData.get("userId") ?? ""));
  if (!result.ok) return result;
  revalidatePath("/admin/users");
  revalidatePath("/admin/companies", "layout");
  return { ok: true, message: "User deleted" };
}
