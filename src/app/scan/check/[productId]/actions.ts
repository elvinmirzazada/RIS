"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createCheckedItem } from "@/lib/items";
import { requireRole } from "@/lib/session";
import { ANSWER_PREFIX } from "./field-names";

export type CheckState = { ok: false; error: string; missing: string[] } | null;


const schema = z.object({
  productId: z.string().min(1),
  orderNumber: z.string().max(100),
  note: z.string().max(2000),
});

export async function saveCheck(_prev: CheckState, formData: FormData): Promise<CheckState> {
  const user = await requireRole("OPERATOR", "MERCHANT_ADMIN", "ADMIN");

  const parsed = schema.safeParse({
    productId: formData.get("productId") ?? "",
    orderNumber: formData.get("orderNumber") ?? "",
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return { ok: false, error: "The form is not valid. Check the order number and note lengths.", missing: [] };

  const answers: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith(ANSWER_PREFIX) && typeof value === "string") answers[key.slice(ANSWER_PREFIX.length)] = value;
  }
  const flaws = formData.getAll("flaw").filter((v): v is string => typeof v === "string");

  const result = await createCheckedItem({
    operatorId: user.id,
    productId: parsed.data.productId,
    answers,
    flaws,
    note: parsed.data.note,
    orderNumber: parsed.data.orderNumber,
  });
  if (!result.ok) return { ok: false, error: result.error, missing: result.missing ?? [] };
  redirect(`/scan/items/${result.itemId}/photos`);
}
