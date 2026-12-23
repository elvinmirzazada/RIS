import { AppShell, type NavItem } from "@/components/ui/app-shell";
import { requireRole } from "@/lib/session";

export default async function ScanLayout({ children }: LayoutProps<"/scan">) {
  const user = await requireRole("OPERATOR", "MERCHANT_ADMIN", "ADMIN");
  const nav: NavItem[] = [
    { href: "/scan", label: "Scan" },
    { href: "/scan/saved", label: "Saved items" },
    { href: "/scan/unidentified", label: "Unidentified item" },
  ];
  if (user.role === "ADMIN" || user.role === "MERCHANT_ADMIN") {
    nav.push({ href: "/items", label: "Items" }, { href: "/admin/merchants", label: "Back to admin" });
  }

  return <AppShell nav={nav} email={user.email} navAt="lg">{children}</AppShell>;
}
