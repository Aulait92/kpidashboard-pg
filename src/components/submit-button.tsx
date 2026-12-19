"use client";

import { useFormStatus } from "react-dom";

// Submit-Button mit Lade-/Deaktiviert-Zustand (verhindert Doppel-Sends) und
// sichtbarem Klick-Feedback (active:scale). Muss innerhalb des <form> stehen.
export function SubmitButton({
  children,
  pendingLabel,
  className,
  ariaLabel,
}: {
  children: React.ReactNode;
  pendingLabel: string;
  className?: string;
  /** Name für Screenreader, wenn der Knopf nur ein Symbol zeigt (z. B. Senden im Chat). */
  ariaLabel?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      aria-label={ariaLabel}
      className={`cursor-pointer transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 ${className ?? ""}`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
