export type NavIcon = "scan" | "list" | "alert";
export type NavItem = { href: string; label: string; match?: string; icon?: NavIcon; short?: string };

// Operator flow screens (check, photos, result) own the bottom of the screen with a fixed action bar,
// so the phone tab bar is hidden there. The top bar (logo = back to Scan, sign out) stays.
export function hidesTabBar(pathname: string): boolean {
  return /^\/scan\/(check\/|items\/[^/]+\/(photos|result)(\/|$))/.test(pathname);
}

// Exactly one entry is current: the one whose path is the longest prefix of the page's path.
export function currentHref(pathname: string, nav: NavItem[]): string | null {
  let best: { href: string; length: number } | null = null;
  for (const item of nav) {
    const base = item.match ?? item.href;
    if ((pathname === base || pathname.startsWith(`${base}/`)) && (!best || base.length > best.length)) {
      best = { href: item.href, length: base.length };
    }
  }
  return best?.href ?? null;
}
