import { describe, expect, it } from "vitest";
import { currentHref, type NavItem } from "./nav";

const scan: NavItem[] = [
  { href: "/scan", label: "Scan" },
  { href: "/scan/saved", label: "Saved items" },
  { href: "/scan/unidentified", label: "Unidentified item" },
  { href: "/items", label: "Items" },
  { href: "/admin/merchants", label: "Back to admin" },
];
const admin: NavItem[] = [
  { href: "/admin/companies", label: "Companies" },
  { href: "/admin/merchants", label: "Merchants" },
  { href: "/admin/users", label: "Users" },
  { href: "/items", label: "Items" },
  { href: "/scan", label: "Scan" },
];

describe("currentHref", () => {
  it("picks the most specific entry", () => {
    expect(currentHref("/scan", scan)).toBe("/scan");
    expect(currentHref("/scan/saved", scan)).toBe("/scan/saved");
    expect(currentHref("/scan/unidentified", scan)).toBe("/scan/unidentified");
    expect(currentHref("/scan/check/abc", scan)).toBe("/scan");
    expect(currentHref("/scan/items/abc/photos", scan)).toBe("/scan");
    expect(currentHref("/admin/merchants/x/products", admin)).toBe("/admin/merchants");
    expect(currentHref("/items/abc", admin)).toBe("/items");
  });
  it("matches whole path segments and may match nothing", () => {
    expect(currentHref("/scanner", scan)).toBeNull();
    expect(currentHref("/login", scan)).toBeNull();
  });
});
