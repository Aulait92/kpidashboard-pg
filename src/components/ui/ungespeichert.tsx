"use client";

// Warnung vor ungespeicherten Änderungen in langen Formularen (UX-Paket 1, 19.12.2026): Provisionen, Empfehlungen,
// Erstinformation, Budget. Wer etwas geändert und nicht gespeichert hat und die Seite verlässt (Link, Navigation,
// Neuladen, Tab schließen), wird einmal gefragt. Nach erfolgreichem Speichern ist das Formular wieder „sauber“.

import { useEffect, useRef } from "react";
import { useConfirm } from "./confirm";

export function useUngespeichertWarnung(form: React.RefObject<HTMLFormElement | null>, ergebnis: { ok?: boolean } | null | undefined) {
  const geaendert = useRef(false);
  const bestaetigen = useConfirm();

  // Nach dem Speichern (neues Ergebnis mit ok) gilt nichts mehr als ungespeichert
  useEffect(() => {
    if (ergebnis?.ok) geaendert.current = false;
  }, [ergebnis]);

  useEffect(() => {
    const f = form.current;
    if (!f) return;
    const merken = (e: Event) => {
      // Versteckte Felder und reine Anzeige zählen nicht
      const t = e.target as HTMLInputElement | null;
      if (t?.type === "hidden" || t?.readOnly) return;
      geaendert.current = true;
    };
    f.addEventListener("input", merken);
    f.addEventListener("change", merken);
    const vorDemVerlassen = (e: BeforeUnloadEvent) => {
      if (!geaendert.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    const klick = async (e: MouseEvent) => {
      if (!geaendert.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || f.contains(a)) return;
      const ziel = new URL(a.href, window.location.href);
      if (ziel.origin !== window.location.origin) return;
      if (ziel.pathname === window.location.pathname && ziel.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      const ok = await bestaetigen({
        title: "Änderungen verwerfen?",
        message: "Sie haben Eingaben noch nicht gespeichert.",
        confirmLabel: "Verwerfen",
        cancelLabel: "Weiter bearbeiten",
        tone: "danger",
      });
      if (!ok) return;
      geaendert.current = false;
      // Denselben Link noch einmal auslösen, jetzt ohne Rückfrage (Next-Link navigiert wie gewohnt)
      a.click();
    };
    window.addEventListener("beforeunload", vorDemVerlassen);
    document.addEventListener("click", klick, true);
    return () => {
      f.removeEventListener("input", merken);
      f.removeEventListener("change", merken);
      window.removeEventListener("beforeunload", vorDemVerlassen);
      document.removeEventListener("click", klick, true);
    };
  }, [form, bestaetigen]);
}
