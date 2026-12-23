import type { NavIcon } from "./nav";

/** Inline tab-bar icons, 28 px, drawn with currentColor. */
export function NavGlyph({ name }: { name: NavIcon }) {
  return (
    <svg aria-hidden width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      {name === "scan" && <path d="M4 10V6a2 2 0 0 1 2-2h4M18 4h4a2 2 0 0 1 2 2v4M24 18v4a2 2 0 0 1-2 2h-4M10 24H6a2 2 0 0 1-2-2v-4M8 14h12" />}
      {name === "list" && <path d="M9 7h15M9 14h15M9 21h15M4 7h.01M4 14h.01M4 21h.01" />}
      {name === "alert" && (
        <>
          <circle cx="14" cy="14" r="10" />
          <path d="M14 8.5v6M14 19h.01" />
        </>
      )}
    </svg>
  );
}
