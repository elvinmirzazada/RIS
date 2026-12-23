"use client";

import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useCallback, useEffect, useRef, useState } from "react";

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "qr_code"] as const;
const DECODE_INTERVAL_MS = 250;
const WASM_URL = "/vendor/zxing_reader.wasm";

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

function describeError(err: unknown): string {
  if (!window.isSecureContext || !navigator.mediaDevices) {
    return "The camera only works on a secure page. Open this app with https:// or on localhost, or type the code instead.";
  }
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Camera access was denied. Allow the camera for this site in the browser settings, then press Scan with camera again.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No camera was found on this device. Type the code or use a handheld scanner instead.";
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return "The camera is in use by another app. Close that app, then press Scan with camera again.";
  }
  return "The camera could not be started. Close the panel and try again, or type the code instead.";
}

export function CameraScanner({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [paused, setPaused] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const openedRef = useRef(false);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setTorchAvailable(false);
    setTorchOn(false);
  }, []);

  const close = useCallback(() => {
    stopCamera();
    setOpen(false);
    setPaused(false);
    setError(null);
  }, [stopCamera]);

  useEffect(() => {
    if (open) {
      openedRef.current = true;
    } else if (openedRef.current) {
      openedRef.current = false;
      document.querySelector<HTMLInputElement>("input[name='code']")?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open || paused) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function run() {
      setError(null);
      setStatus("Starting the camera...");
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError(describeError(null));
        return;
      }
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
      } catch (err) {
        if (!cancelled) setError(describeError(err));
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const capabilities = stream.getVideoTracks()[0]?.getCapabilities?.() as { torch?: boolean } | undefined;
      setTorchAvailable(Boolean(capabilities?.torch));
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        if (!cancelled) setError(describeError(null));
        return;
      }

      setStatus("Loading the scanner...");
      let detector: Detector;
      try {
        const lib = await import("barcode-detector/ponyfill");
        lib.prepareZXingModule({
          overrides: {
            locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? WASM_URL : prefix + path),
          },
        });
        detector = new lib.BarcodeDetector({ formats: [...FORMATS] });
      } catch {
        if (!cancelled) setError("The scanner could not be loaded. Reload the page or type the code instead.");
        return;
      }
      if (cancelled) return;

      setStatus("Point the camera at the barcode.");
      let last: string | null = null;

      const tick = async () => {
        if (cancelled) return;
        let value: string | null = null;
        try {
          if (video.readyState >= 2) {
            const found = await detector.detect(video);
            value = found[0]?.rawValue?.trim() || null;
          }
        } catch {
          value = null;
        }
        if (cancelled) return;
        if (value && value === last) {
          cancelled = true;
          stopCamera();
          navigator.vibrate?.(100);
          setFlash(true);
          setStatus(`Read ${value}`);
          setTimeout(() => {
            setFlash(false);
            setOpen(false);
            router.push(`/scan?code=${encodeURIComponent(value)}`);
          }, 250);
          return;
        }
        last = value;
        timer = setTimeout(tick, DECODE_INTERVAL_MS);
      };
      tick();
    }

    run();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      stopCamera();
    };
  }, [open, paused, attempt, stopCamera, router]);

  useEffect(() => {
    if (!open) return;
    const onVisibility = () => {
      if (document.hidden) {
        stopCamera();
        setPaused(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [open, stopCamera]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      setTorchAvailable(false);
    }
  }

  return (
    <>
      <Button
        variant="secondary"
        size="lg"
        disabled={disabled}
        onClick={() => {
          setPaused(false);
          setAttempt((n) => n + 1);
          setOpen(true);
        }}
        className="w-full"
      >
        <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10" />
        </svg>
        Scan with camera
      </Button>

      {open && (
        <section
          data-camera-panel
          aria-label="Camera scanner"
          className="flex w-full flex-col gap-3 rounded-card border-2 border-line-strong bg-sunken p-3"
        >
          <div className="relative overflow-hidden rounded-control bg-ink">
            <video
              ref={videoRef}
              playsInline
              muted
              className="aspect-video max-h-[60vh] w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className={`h-1/2 w-4/5 rounded-control border-4 ${flash ? "border-success-soft bg-success-soft/40" : "border-white/80"}`}
              />
            </div>
          </div>
          <p role="status" className="min-h-6 text-base">
            {error ? "" : paused ? "The camera stopped because the page was hidden." : status}
          </p>
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="flex flex-wrap gap-2">
            {paused && (
              <Button
                size="lg"
                onClick={() => {
                  setPaused(false);
                  setAttempt((n) => n + 1);
                }}
              >
                Resume camera
              </Button>
            )}
            {error && !paused && (
              <Button variant="secondary" size="lg" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </Button>
            )}
            {torchAvailable && (
              <Button variant="secondary" size="lg" aria-pressed={torchOn} onClick={toggleTorch}>
                {torchOn ? "Torch off" : "Torch on"}
              </Button>
            )}
            <Button variant="secondary" size="lg" onClick={close} className="ml-auto">
              Close
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
