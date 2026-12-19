// Schalter (UX-Paket 1, 19.12.2026): überall gleich, sichtbar 28 × 48 px wie bisher, Tippfläche 44 × 64 px
// (unsichtbarer Rand), Fokusring für die Tastatur. Text daneben antippbar machen: <label htmlFor={id}> um den Text
// und dieselbe id am Schalter.

import { cn } from "@/lib/utils";

/** Unsichtbare Tippfläche um kleine Bedienelemente (mindestens 40 px am Handy). */
export const TIPPFLAECHE = "relative before:absolute before:-inset-2 before:content-['']";

export function Switch({
  checked,
  className,
  ...props
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "role" | "aria-checked"> & { checked: boolean }) {
  return (
    <button
      type="button"
      {...props}
      role="switch"
      aria-checked={checked}
      className={cn(
        TIPPFLAECHE,
        "h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] focus-visible:ring-offset-2 disabled:opacity-60",
        checked ? "bg-[color:var(--brand)]" : "bg-slate-300",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left] motion-reduce:transition-none", checked ? "left-[22px]" : "left-0.5")}
      />
    </button>
  );
}
