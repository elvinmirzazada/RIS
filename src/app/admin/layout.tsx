import { AppShell, type NavItem } from "@/components/ui/app-shell";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");
  const isPlatformAdmin = user.role === "ADMIN";
  const company =
    !isPlatformAdmin && user.companyId
      ? await prisma.company.findUnique({ where: { id: user.companyId }, select: { name: true } })
      : null;

  const nav: NavItem[] = [];
  if (isPlatformAdmin) nav.push({ href: "/admin/companies", label: "Companies" });
  nav.push(
    { href: "/admin/merchants", label: "Merchants" },
    { href: "/admin/users", label: "Users" },
    { href: "/admin/usage", label: "Usage" },
  );
  nav.push({ href: "/items", label: "Items" });
  nav.push({ href: "/scan", label: "Scan" });

  return (
    <AppShell nav={nav} context={company?.name} email={user.email} navAt="lg">
      {children}
    </AppShell>
  );
}
