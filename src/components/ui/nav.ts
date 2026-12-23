export type NavItem = { href: string; label: string; match?: string };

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
