"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { shrinkPhoto } from "./shrink-photo";

export function ShotTile({
  itemId,
  shotType,
  label,
  hint,
  required,
  photoId,
}: {
  itemId: string;
  shotType: string;
  label: string;
  hint: string;
  required: boolean;
  photoId: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedId, setUploadedId] = useState<string | null>(null);
  const shownId = uploadedId ?? photoId;

  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const shrunk = await shrinkPhoto(file);
      if (!shrunk.ok) {
        setError(shrunk.error);
        return;
      }
      const body = new FormData();
      body.set("shotType", shotType);
      body.set("file", shrunk.blob, "photo.jpg");
      const res = await fetch(`/scan/items/${itemId}/photos/upload`, { method: "POST", body });
      const data = (await res.json().catch(() => null)) as { ok: boolean; error?: string; photoId?: string } | null;
      if (res.ok && data?.ok) {
        await fetch(`/photos/${data.photoId}`, { cache: "reload" }).catch(() => {});
        setUploadedId(data.photoId ?? null);
        router.refresh();
      } else {
        setError(data?.error ?? "Upload failed. Try again.");
      }
    } catch {
      setError("Upload failed. Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const buttonText = busy ? "Uploading..." : shownId ? "Retake" : "Take photo";

  return (
    <Card as="div" className="flex flex-col gap-3 p-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold">{label}</h2>
          <Badge tone={required ? (shownId ? "success" : "warning") : "neutral"}>
            {required ? "Required" : "Optional"}
          </Badge>
          {shownId && <Badge tone="success">Done</Badge>}
        </div>
        <p className="mt-1 text-base text-muted">{hint}</p>
      </div>

      {shownId && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/photos/${shownId}`}
          alt={label}
          className="aspect-[4/3] w-full rounded-control border border-line bg-sunken object-contain"
        />
      )}

      <label
        className={cn(
          buttonClass(shownId ? "secondary" : "primary", "lg", "w-full cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-accent"),
          busy && "opacity-60",
        )}
      >
        {buttonText}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          disabled={busy}
          className="sr-only"
          onChange={(e) => upload(e.currentTarget)}
        />
      </label>

      {error && <Alert tone="danger">{error}</Alert>}
    </Card>
  );
}
