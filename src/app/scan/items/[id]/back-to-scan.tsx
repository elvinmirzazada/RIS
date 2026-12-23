"use client";

import { useEffect, useRef } from "react";
import { ButtonLink } from "@/components/ui/button";

export function BackToScan() {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <ButtonLink ref={ref} href="/scan" variant="primary" size="lg" className="w-full">
      Back to scan
    </ButtonLink>
  );
}
