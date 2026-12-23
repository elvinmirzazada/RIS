"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { SignOutButton } from "@/components/sign-out-button";
import { cn } from "./cn";
import { AppLink as Link, ProgressBar } from "./link-progress";
import { currentHref, hidesTabBar, type NavItem } from "./nav";
import { NavGlyph } from "./nav-icons";

export type { NavItem };


const NAV_AT = {
  md: { show: "hidden md:flex", hide: "md:hidden", ml: "ml-4 hidden items-center gap-1 md:flex", email: "max-w-72" },
  lg: { show: "hidden lg:flex", hide: "lg:hidden", ml: "ml-2 hidden items-center gap-1 lg:flex", email: "max-w-40 xl:max-w-72" },
} as const;

/**
 * The one application shell: top bar with brand, navigation, who is signed in, sign out.
 * From md up the navigation sits in the bar; on a phone it opens as a full-width menu.
 */
export function AppShell({
  nav,
  context,
  email,
  children,
  width = "page",
  navAt = "md",
  tabBar,
}: {
  nav: NavItem[];
  context?: string | null;
  email: string;
  children: ReactNode;
  width?: "page" | "narrow";
  /** Breakpoint from which the links sit in the bar. Use "lg" when there are more than four links. */
  navAt?: "md" | "lg";
  /** Operator on a phone: these links become a bottom tab bar below 1024 px and the top Menu button is not rendered. */
  tabBar?: NavItem[];
}) {
  const bp = NAV_AT[navAt];
  const pathname = usePathname();
  const current = currentHref(pathname, nav);
  const tabsShown = !!tabBar && !hidesTabBar(pathname);
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const setOpen = (v: boolean) => setOpenAt(v ? pathname : null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const linkClass = (active: boolean) =>
    cn(
      "flex min-h-touch items-center rounded-control px-4 text-base font-medium transition-colors lg:px-3 xl:px-4",
      active ? "bg-sunken text-ink" : "text-muted hover:bg-sunken hover:text-ink",
    );

  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2">
        Skip to content
      </a>
      <ProgressBar />
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex h-topbar w-full max-w-page items-center gap-4 px-4 md:px-6">
          <div className="flex min-w-0 shrink-0 flex-col">
            <Link href={nav[0]?.href ?? "/"} className="shrink-0 rounded-control text-lg font-semibold">
              Returns inspection
            </Link>
            {tabBar && <span className="truncate text-sm leading-tight text-muted lg:hidden">{email}</span>}
          </div>
          <nav aria-label="Main" className={bp.ml}>
            {nav.map((item) => (
              <Link key={item.href} href={item.href} aria-current={item.href === current ? "page" : undefined} className={linkClass(item.href === current)}>
                {item.label}
              </Link>
            ))}
          </nav>
          <div className={cn("ml-auto min-w-0 items-center gap-3", bp.show)}>
            {context && <span className="shrink-0 text-base font-medium">{context}</span>}
            <span className={cn("truncate text-base text-muted", bp.email)}>{email}</span>
            <SignOutButton />
          </div>
          {tabBar && (
            <div className="ml-auto lg:hidden">
              <SignOutButton />
            </div>
          )}
          {!tabBar && <button
            type="button"
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen(!open)}
            className={cn("ml-auto inline-flex min-h-touch min-w-touch items-center justify-center gap-2 rounded-control px-3 text-base font-medium hover:bg-sunken", bp.hide)}
          >
            <svg aria-hidden width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {open ? <path d="M5 5l12 12M17 5L5 17" /> : <path d="M3 6h16M3 11h16M3 16h16" />}
            </svg>
            Menu
          </button>}
        </div>
        {open && !tabBar && (
          <div id="mobile-menu" className={cn("absolute inset-x-0 top-full border-b border-line bg-surface p-3 shadow-raised", bp.hide)}>
            {context && <p className="px-4 pb-2 text-base font-medium">{context}</p>}
            <nav aria-label="Main" className="flex flex-col gap-1">
              {nav.map((item) => (
                <Link key={item.href} href={item.href} aria-current={item.href === current ? "page" : undefined} className={linkClass(item.href === current)}>
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-line px-1 pt-3">
              <span className="min-w-0 truncate px-3 text-base text-muted">{email}</span>
              <SignOutButton />
            </div>
          </div>
        )}
      </header>
      <main id="main" className={cn("mx-auto w-full flex-1 px-4 py-6 md:px-6 md:py-8", tabsShown && "pb-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom)+1.5rem)] lg:pb-8", width === "page" ? "max-w-page" : "max-w-3xl")}>
        {children}
      </main>
      {tabsShown && tabBar && (
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-raised lg:hidden">
          <ul className="flex">
            {tabBar.map((item) => {
              const active = item.href === current;
              return (
                <li key={item.href} className="flex-1">
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-tabbar flex-col items-center justify-center gap-0.5 border-t-4 px-1 text-center text-sm leading-tight transition-colors",
                      active ? "border-accent bg-accent-soft font-semibold text-accent-ink" : "border-transparent font-medium text-muted hover:bg-sunken hover:text-ink",
                    )}
                  >
                    {item.icon && <NavGlyph name={item.icon} />}
                    {item.short ? (
                      <span>
                        {item.short}
                        <span className="sr-only"> {item.label.slice(item.short.length).trim()}</span>
                      </span>
                    ) : (
                      item.label
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}
