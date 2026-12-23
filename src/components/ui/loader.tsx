import { cn } from "./cn";

/**
 * The platform loader: a glowing core inside two counter-rotating gradient arcs.
 * Pure SVG and CSS (keyframes in globals.css). `Loader` fills the content area while a page loads;
 * `Spinner` is the small version for buttons. Reduced motion swaps the rotation for a calm pulse.
 */
export function Loader({ label = "Loading", className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn("loader-delay flex min-h-[60vh] flex-col items-center justify-center gap-5", className)}>
      <svg aria-hidden viewBox="0 0 120 120" className="loader-glow size-24 text-accent sm:size-28">
        <defs>
          <linearGradient id="loader-sweep" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="1" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r="50" fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="4" />
        <circle cx="60" cy="60" r="50" fill="none" stroke="url(#loader-sweep)" strokeWidth="5" strokeLinecap="round" strokeDasharray="190 125" className="loader-spin" />
        <circle cx="60" cy="60" r="34" fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="3" />
        <circle cx="60" cy="60" r="34" fill="none" stroke="url(#loader-sweep)" strokeWidth="4" strokeLinecap="round" strokeDasharray="90 124" className="loader-spin-reverse" />
        <circle cx="60" cy="60" r="9" fill="currentColor" className="loader-core" />
      </svg>
      <p aria-hidden className="text-base font-medium text-muted">{label}</p>
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** Small inline version for buttons and rows. Decorative: the button carries aria-busy and its pending label. */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cn("size-5 shrink-0", className)} fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
      <circle cx="12" cy="12" r="9" strokeOpacity="0.25" />
      <path d="M12 3a9 9 0 0 1 9 9" className="loader-spin" />
    </svg>
  );
}
