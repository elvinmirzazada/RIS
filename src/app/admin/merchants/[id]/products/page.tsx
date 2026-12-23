import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";

// Products moved to /admin/products; keep the old address working.
export default async function OldProductsPage({ params }: PageProps<"/admin/merchants/[id]/products">) {
  await requireRole("ADMIN", "MERCHANT_ADMIN");
  const { id } = await params;
  redirect(`/admin/products?merchant=${encodeURIComponent(id)}`);
}
