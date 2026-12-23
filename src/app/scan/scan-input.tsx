"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

const INTERACTIVE = "a, button, select, input, textarea, label, summary, [role='button']";

export function ScanInput({ defaultValue, disabled }: { defaultValue: string; disabled: boolean }) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const input = ref.current;
    if (!input || disabled) return;
    input.focus();
    input.select();
    const onClick = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest(INTERACTIVE)) return;
      if (document.querySelector("[data-camera-panel]")) return;
      input.focus();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [disabled, defaultValue]);

  return (
    <form method="get" action="/scan" className="flex flex-col gap-2 sm:flex-row">
      <Input
        ref={ref}
        name="code"
        defaultValue={defaultValue}
        disabled={disabled}
        autoFocus
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        inputMode="text"
        enterKeyHint="search"
        size="lg"
        aria-label="Scan or type a code, SKU or title"
        placeholder={disabled ? "Choose a merchant first" : "Scan a barcode or type a SKU or title"}
        className="min-w-0 sm:flex-1 border-2 border-accent text-2xl disabled:border-line-strong"
      />
      <Button type="submit" size="lg" disabled={disabled} className="max-sm:w-full">
        Search
      </Button>
    </form>
  );
}
