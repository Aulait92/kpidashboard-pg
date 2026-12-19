"use client";

// Auswahlfenster: auf dem Handy von unten, am Desktop mittig. Für alle
// Neben-Aktionen einer Zeile, damit pro Zeile nur eine Hauptaktion sichtbar ist.

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { portalZiel } from "@/lib/portal-ziel";
import { impact } from "@/lib/haptics";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type SheetAction = {
  label: string;
  icon?: LucideIcon;
  tone?: "danger" | "primary";
  href?: string;
  onSelect?: () => void;
  /** Fenster nicht schließen (die Auswahl öffnet einen Folgeschritt). */
  keepOpen?: boolean;
};

export function Sheet({
  open,
  onClose,
  title,
  message,
  children,
  footer,
  schliessenText = "Abbrechen",
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  message?: string;
  children: React.ReactNode;
  /** Eigene Fußzeile statt „Abbrechen“ (z. B. „Fertig“, wenn Änderungen automatisch gespeichert werden) */
  footer?: React.ReactNode;
  /** Text des Schließen-Knopfs unten, z. B. „Schließen“, wenn schon gespeichert ist (nichts abzubrechen) */
  schliessenText?: string;
}) {
  // Nach unten wischen schließt (Ole, 16.11.2026: „Ich kann hier nicht runterwischen“), nur am Griff bzw. an der
  // Kopfzeile, damit das Scrollen der Liste nicht ausgelöst wird.
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const wisch = {
    onTouchStart: (e: React.TouchEvent) => void (start.current = e.touches[0].clientY),
    onTouchMove: (e: React.TouchEvent) => {
      if (start.current == null) return;
      setDrag(Math.max(0, e.touches[0].clientY - start.current));
    },
    onTouchEnd: () => {
      const weit = drag > 80;
      start.current = null;
      setDrag(0);
      if (weit) onClose();
    },
  };
  const titelId = useId();
  const textId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  // onClose ändert sich bei jedem Rendern der Eltern; die Fokusführung soll nur beim Öffnen/Schließen laufen.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    impact("light"); // Auswahlfenster/Kontextmenü öffnet
    // Fokus ins Fenster (Tastatur, Screenreader) und beim Schließen zurück an den auslösenden Knopf (UX-Paket 1)
    const vorher = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const fokusierbar = () =>
      Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
    const t = window.setTimeout(() => {
      const d = dialogRef.current;
      if (d && !d.contains(document.activeElement)) d.focus({ preventScroll: true });
    }, 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
      // Tab bleibt im Fenster
      if (e.key === "Tab" && dialogRef.current) {
        const el = fokusierbar();
        if (!el.length) return;
        const erstes = el[0];
        const letztes = el[el.length - 1];
        if (e.shiftKey && (document.activeElement === erstes || document.activeElement === dialogRef.current)) {
          e.preventDefault();
          letztes.focus();
        } else if (!e.shiftKey && document.activeElement === letztes) {
          e.preventDefault();
          erstes.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      if (vorher && document.contains(vorher)) vorher.focus({ preventScroll: true });
    };
  }, [open]);
  if (!open) return null;
  // Per Portal direkt an <body> (Ole, 17.11.2026: Fenster oben abgeschnitten). Sonst ist „fixed“ an einen Vorfahren mit
  // transform/filter gebunden (z. B. animierte Karte) statt an den Bildschirm.
  const fenster = (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="ui-backdrop absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titelId : undefined}
        aria-describedby={message ? textId : undefined}
        tabIndex={-1}
        className="ui-sheet relative flex outline-none max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[var(--radius-lg)] bg-white pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow-lg)] sm:max-h-[85vh] sm:rounded-[var(--radius-lg)] sm:pb-0"
        style={drag ? { transform: `translateY(${drag}px)`, transition: "none" } : undefined}
      >
        <div {...wisch} className="shrink-0 touch-none">
          <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-[color:var(--border-strong)] sm:hidden" />
          {title || message ? (
            <div className="border-b border-[color:var(--border)] px-5 pb-3 pt-3">
              {title ? <h2 id={titelId} className="text-[15px] font-semibold">{title}</h2> : null}
              {message ? <p id={textId} className="mt-0.5 text-xs text-[color:var(--muted)]">{message}</p> : null}
            </div>
          ) : (
            <div className="h-3 sm:hidden" />
          )}
        </div>
        {/* Inhalt scrollt, Kopf und „Abbrechen“ bleiben stehen */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer ?? (
          <button
            type="button"
            onClick={onClose}
            className="h-12 w-full shrink-0 border-t border-[color:var(--border)] text-sm font-medium text-[color:var(--muted)] hover:bg-[color:var(--surface-sunken)] focus-visible:bg-[color:var(--surface-sunken)] focus-visible:outline-none"
          >
            {schliessenText}
          </button>
        )}
      </div>
    </div>
  );
  if (typeof document === "undefined") return fenster;
  // In einem offenen <dialog> (showModal, z. B. Kontakt-Fenster über der Liste) liegt alles andere im Hintergrund
  // und ist nicht bedienbar („Mehr“ öffnete nichts, Ole 19.11.2026). Dann in den obersten offenen Dialog hängen,
  // sonst wie bisher an <body>.
  return createPortal(fenster, portalZiel());
}

export function ActionSheet({
  open,
  onClose,
  title,
  message,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  message?: string;
  actions: SheetAction[];
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title} message={message}>
      <ul className="divide-y divide-[color:var(--border)]">
        {actions.map((a) => {
          const cls = cn(
            "flex h-12 w-full items-center gap-3 px-5 text-left text-[15px] transition hover:bg-[color:var(--surface-sunken)] focus-visible:bg-[color:var(--surface-sunken)] focus-visible:outline-none active:bg-[color:var(--surface-sunken)]",
            a.tone === "danger" ? "text-rose-700" : a.tone === "primary" ? "font-semibold text-[color:var(--brand)]" : "text-[color:var(--foreground)]",
          );
          const inner = (
            <>
              {a.icon ? (
                <a.icon
                  className={cn(
                    "h-[18px] w-[18px] shrink-0",
                    a.tone === "danger" ? "text-rose-600" : a.tone === "primary" ? "text-[color:var(--brand)]" : "text-[color:var(--muted)]",
                  )}
                />
              ) : null}
              {a.label}
            </>
          );
          return (
            <li key={a.label}>
              {a.href ? (
                <a
                  href={a.href}
                  className={cls}
                  data-tone={a.tone === "danger" ? "danger" : undefined}
                  onClick={() => {
                    if (!a.keepOpen) onClose();
                    a.onSelect?.();
                  }}
                >
                  {inner}
                </a>
              ) : (
                <button
                  type="button"
                  className={cls}
                  data-tone={a.tone === "danger" ? "danger" : undefined}
                  onClick={() => {
                    if (!a.keepOpen) onClose();
                    a.onSelect?.();
                  }}
                >
                  {inner}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

/** Ganze Zeile antippbar (öffnet z. B. das Auswahlfenster); Buttons darin stoppen das Antippen. */
export function TapRow({
  onTap,
  children,
  className,
}: {
  onTap: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <li
      role="button"
      tabIndex={0}
      onClick={onTap}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onTap();
        }
      }}
      className={cn(
        "ui-fade-in flex cursor-pointer items-center gap-3 px-5 py-3.5 transition hover:bg-[color:var(--surface-sunken)] active:bg-[color:var(--surface-sunken)]",
        className,
      )}
    >
      {children}
    </li>
  );
}
