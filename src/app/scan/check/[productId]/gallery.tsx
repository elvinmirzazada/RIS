"use client";

import { useState } from "react";
import { cn } from "@/components/ui/cn";

export function Gallery({ photos, title, className }: { photos: string[]; title: string; className?: string }) {
  const [index, setIndex] = useState(0);
  if (photos.length === 0) {
    return (
      <div className={cn("flex aspect-square items-center justify-center rounded-control bg-sunken p-2 text-center text-sm text-muted", className)}>
        No catalog photo
      </div>
    );
  }
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photos[index]} alt={title} className="aspect-square w-full rounded-control bg-sunken object-contain" />
      {photos.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {photos.map((src, i) => (
            <button
              key={`${i}-${src}`}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Show photo ${i + 1}`}
              aria-pressed={i === index}
              className={cn("size-12 overflow-hidden rounded-control border-2 bg-sunken", i === index ? "border-accent" : "border-line")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
