"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { discardItem, finalizeItem } from "@/lib/items";
import { requireRole } from "@/lib/session";

export type FinalizeState = { ok: false; error: string; missingShots?: string[] } | null;
export type DiscardState = { ok: false; error: string } | null;

const idSchema = z.string().min(1).max(64);

export async function finalizeItemAction(itemId: string): Promise<FinalizeState> {
  const user = await requireRole("OPERATOR", "MERCHANT_ADMIN", "ADMIN");
  const id = idSchema.safeParse(itemId);
  if (!id.success) return { ok: false, error: "Item not found." };

  const result = await finalizeItem({ itemId: id.data, actor: user });
  if (!result.ok) return { ok: false, error: result.error, missingShots: result.missingShots };
  redirect(`/scan?saved=${encodeURIComponent(id.data)}`);
}

export async function discardItemAction(itemId: string): Promise<DiscardState> {
  const user = await requireRole("OPERATOR", "MERCHANT_ADMIN", "ADMIN");
  const id = idSchema.safeParse(itemId);
  if (!id.success) return { ok: false, error: "Item not found." };

  const result = await discardItem({ itemId: id.data, actor: user });
  if (!result.ok) return { ok: false, error: result.error };
  redirect("/scan");
}
