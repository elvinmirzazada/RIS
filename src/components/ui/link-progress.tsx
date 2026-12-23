"use client";

import Link, { useLinkStatus } from "next/link";
import { useEffect, useId, useSyncExternalStore, type ComponentProps } from "react";
import { cn } from "./cn";

// Tiny shared store: every AppLink that is pending registers here, the progress bar reads it.
const pendingIds = new Set<string>();
const listeners = new Set<() => void>();
let snapshot = false;

function publish() {
  const next = pendingIds.size > 0;
  if (next === snapshot) return;
  snapshot = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

function PendingSignal() {
  const { pending } = useLinkStatus();
  const id = useId();
  useEffect(() => {
    if (!pending) return;
    pendingIds.add(id);
    publish();
    return () => {
      pendingIds.delete(id);
      publish();
    };
  }, [pending, id]);
  return null;
}

/** `next/link` that tells the top progress bar when its navigation is pending. Use it instead of Link. */
export function AppLink({ children, ...rest }: ComponentProps<typeof Link>) {
  return (
    <Link {...rest}>
      {children}
      <PendingSignal />
    </Link>
  );
}

/** Slim animated bar at the top of the shell. Always rendered (no layout shift); visible only while a link is pending. */
export function ProgressBar() {
  const active = useSyncExternalStore(subscribe, () => snapshot, () => false);
  return (
    <div aria-hidden className={cn("progress-bar pointer-events-none fixed inset-x-0 top-0 z-50 h-1 overflow-hidden transition-opacity duration-200", active ? "opacity-100" : "opacity-0")}>
      <div className="progress-bar-sweep h-full w-1/3 rounded-pill bg-accent" />
    </div>
  );
}
