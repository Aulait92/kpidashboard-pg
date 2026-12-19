"use client";

// Rückfrage im App-Stil statt window.confirm (UX-Paket 1, 19.12.2026): gleiches Fenster wie alle Auswahlfenster
// (Sheet: Handy von unten, Desktop mittig), gleiche Frage, Knopf als Handlung. In der iPhone-App wirkte der
// Browser-Dialog wie ein Systemfehler.
//
//   const bestaetigen = useConfirm();
//   if (!(await bestaetigen({ title: "Vorlage löschen?", confirmLabel: "Löschen", tone: "danger" }))) return;

import { createContext, useCallback, useContext, useRef, useState } from "react";
import { Sheet } from "./sheet";
import { buttonClass } from "./index";

export type ConfirmInput = {
  /** Die Frage, z. B. „Vorlage „Erstkontakt“ löschen?“ */
  title: string;
  /** Höchstens ein Satz, was danach passiert. */
  message?: string;
  /** Knopf als Handlung, z. B. „Löschen“, „Übernehmen“. */
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
};

type Offen = ConfirmInput & { resolve: (ok: boolean) => void };

const ConfirmContext = createContext<((input: ConfirmInput) => Promise<boolean>) | null>(null);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [offen, setOffen] = useState<Offen | null>(null);
  const offenRef = useRef<Offen | null>(null);

  const fertig = useCallback((ok: boolean) => {
    const o = offenRef.current;
    offenRef.current = null;
    setOffen(null);
    o?.resolve(ok);
  }, []);

  const bestaetigen = useCallback((input: ConfirmInput) => {
    offenRef.current?.resolve(false);
    return new Promise<boolean>((resolve) => {
      const o = { ...input, resolve };
      offenRef.current = o;
      setOffen(o);
    });
  }, []);

  const schliessen = useCallback(() => fertig(false), [fertig]);

  return (
    <ConfirmContext.Provider value={bestaetigen}>
      {children}
      <Sheet
        open={!!offen}
        onClose={schliessen}
        title={offen?.title}
        message={offen?.message}
        footer={
          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-[color:var(--border)] px-5 py-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={schliessen} className={buttonClass("secondary", "md", "w-full sm:w-auto")}>
              {offen?.cancelLabel ?? "Abbrechen"}
            </button>
            <button
              type="button"
              onClick={() => fertig(true)}
              className={buttonClass(offen?.tone === "danger" ? "danger" : "primary", "md", "w-full sm:w-auto")}
              data-tone={offen?.tone === "danger" ? "danger" : undefined}
            >
              {offen?.confirmLabel}
            </button>
          </div>
        }
      >
        {null}
      </Sheet>
    </ConfirmContext.Provider>
  );
}

/** Rückfrage im App-Stil. Außerhalb des Providers (selten) fällt sie auf window.confirm zurück. */
export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  return useCallback(
    (input: ConfirmInput) => {
      if (ctx) return ctx(input);
      return Promise.resolve(typeof window !== "undefined" && window.confirm([input.title, input.message].filter(Boolean).join("\n\n")));
    },
    [ctx],
  );
}

/**
 * Absende-Knopf eines (Server-)Formulars mit Rückfrage im App-Stil, z. B. „Trennen“ oder „Entwurf löschen“ ohne
 * Rückweg. Sieht aus wie bisher (className bleibt), fragt nur vorher.
 */
export function ConfirmSubmitButton({
  confirm,
  className,
  children,
  disabled,
  ...rest
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type" | "onClick"> & { confirm: ConfirmInput }) {
  const bestaetigen = useConfirm();
  return (
    <button
      {...rest}
      type="submit"
      disabled={disabled}
      className={className}
      onClick={async (e) => {
        e.preventDefault();
        const knopf = e.currentTarget;
        const form = knopf.form;
        if (!form || !(await bestaetigen(confirm))) return;
        form.requestSubmit(knopf);
      }}
    >
      {children}
    </button>
  );
}
