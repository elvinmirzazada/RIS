import type { NavItem } from "@/components/ui/app-shell";

// The menu of an admin or merchant admin. It is the same on every page they can open (admin, items), so it does not change when they move around.
export function adminNav(isPlatformAdmin: boolean): NavItem[] {
  const nav: NavItem[] = [];
  if (isPlatformAdmin) nav.push({ href: "/admin/companies", label: "Companies" });
  nav.push(
    { href: "/admin/merchants", label: "Merchants" },
    { href: "/admin/products", label: "Products" },
    { href: "/admin/users", label: "Users" },
    { href: "/admin/usage", label: "Usage" },
    { href: "/items", label: "Items" },
    { href: "/scan", label: "Scan" },
  );
  return nav;
}
