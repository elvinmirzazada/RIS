import { AppShell, type NavItem } from "@/components/ui/app-shell";
import { adminNav } from "@/app/admin/nav";
import { requireRole } from "@/lib/session";
import { prisma } from "@/lib/db";

export default async function ItemsLayout({ children }: LayoutProps<"/items">) {
  const user = await requireRole("MERCHANT", "MERCHANT_ADMIN", "ADMIN");
  const isAdmin = user.role === "ADMIN" || user.role === "MERCHANT_ADMIN";

  // Admins keep the same menu as on the admin pages; a merchant viewer only has the list.
  if (isAdmin) {
    const company =
      user.role === "MERCHANT_ADMIN" && user.companyId
        ? await prisma.company.findUnique({ where: { id: user.companyId }, select: { name: true } })
        : null;
    return (
      <AppShell nav={adminNav(user.role === "ADMIN")} context={company?.name} email={user.email} navAt="lg">
        {children}
      </AppShell>
    );
  }

  const merchant = user.merchantId
    ? await prisma.merchant.findUnique({ where: { id: user.merchantId }, select: { name: true } })
    : null;
  const nav: NavItem[] = [{ href: "/items", label: "Items" }];
  return <AppShell nav={nav} context={merchant?.name} email={user.email}>{children}</AppShell>;
}
