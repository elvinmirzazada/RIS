import { AppShell, type NavItem } from "@/components/ui/app-shell";
import { requireRole } from "@/lib/session";
import { prisma } from "@/lib/db";

export default async function ItemsLayout({ children }: LayoutProps<"/items">) {
  const user = await requireRole("MERCHANT", "MERCHANT_ADMIN", "ADMIN");
  const merchant =
    user.role === "MERCHANT" && user.merchantId
      ? await prisma.merchant.findUnique({ where: { id: user.merchantId }, select: { name: true } })
      : null;
  const nav: NavItem[] = [{ href: "/items", label: "Items" }];
  if (user.role === "ADMIN" || user.role === "MERCHANT_ADMIN") nav.push({ href: "/admin/merchants", label: "Back to admin" });

  return <AppShell nav={nav} context={merchant?.name} email={user.email}>{children}</AppShell>;
}
