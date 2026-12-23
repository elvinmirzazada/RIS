import { AppShell } from "@/components/ui/app-shell";
import { adminNav } from "@/app/admin/nav";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");
  const isPlatformAdmin = user.role === "ADMIN";
  const company =
    !isPlatformAdmin && user.companyId
      ? await prisma.company.findUnique({ where: { id: user.companyId }, select: { name: true } })
      : null;

  const nav = adminNav(isPlatformAdmin);

  return (
    <AppShell nav={nav} context={company?.name} email={user.email} navAt="lg">
      {children}
    </AppShell>
  );
}
