"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { canAccessMerchant } from "@/lib/access";
import { NOTE_MAX, createUnidentifiedItem } from "@/lib/items";
import { MERCHANT_COOKIE, getCurrentMerchantId } from "@/lib/scan/current-merchant";
import { requireRole } from "@/lib/session";

export type ScanActionState = { ok: false; error: string } | null;

export async function setCurrentMerchant(merchantId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireRole("OPERATOR", "MERCHANT_ADMIN", "ADMIN");
  const parsed = z.string().min(1).max(64).safeParse(merchantId);
  if (!parsed.success) return { ok: false, error: "Choose a merchant" };
  if (!(await canAccessMerchant(user, parsed.data))) return { ok: false, error: "Merchant not found" };

  (await cookies()).set(MERCHANT_COOKIE, parsed.data, {
    httpOnly: true,
    sameSite: "lax",
    path: "/scan",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/scan", "layout");
  return { ok: true };
}

const noteSchema = z.string().trim().min(1, "A note is required").max(NOTE_MAX, `Note must be at most ${NOTE_MAX} characters`);

export async function saveUnidentified(_prev: ScanActionState, formData: FormData): Promise<ScanActionState> {
  const user = await requireRole("OPERATOR", "MERCHANT_ADMIN", "ADMIN");
  const parsed = noteSchema.safeParse(String(formData.get("note") ?? ""));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const merchantId = await getCurrentMerchantId(user);
  if (!merchantId) return { ok: false, error: "Choose a merchant on the Scan screen first" };

  const result = await createUnidentifiedItem({ operatorId: user.id, merchantId, note: parsed.data });
  if (!result.ok) return { ok: false, error: result.error };
  redirect(`/scan/items/${result.itemId}/photos`);
}
