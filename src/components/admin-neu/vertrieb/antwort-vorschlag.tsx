"use client";

// Antwortvorschlag unter der offenen Antwort in „Cold Mails“ (Ole, 24.11.2026). Wer: Ole bzw. ein Admin, Aufgabe: auf
// eine Antwort mit einem Klick passend antworten, und alles Nötige passiert danach (Sperre, Instantly, Aufgaben, Verloren,
// Löschung). Aufbau: Art und Frist, Sie/Du, Betreff, Text (bearbeitbar), eine Hauptaktion „Senden und erledigen“, darunter
// eine Zeile, was danach passiert. Abmahnung: nur Hinweis, kein Senden.

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Send } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { antwortVorschlagAction, antwortVorschlagSendenAction } from "@/app/admin/neu/vertrieb/antwortvorschlag-actions";
import type { VorschlagDaten } from "@/lib/vertrieb/antwortvorschlag-server";
import { cn } from "@/lib/utils";

type Daten = Extract<VorschlagDaten, { ok: true }>;

export function AntwortVorschlag({ contactId, emailId }: { contactId: string; emailId: string }) {
  const router = useRouter();
  const [d, setD] = useState<Daten | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);
  const [du, setDu] = useState(false);
  const [betreff, setBetreff] = useState("");
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  // Zuletzt automatisch gefüllter Text: nur den überschreibt ein Wechsel von Sie/Du, eigene Änderungen bleiben
  const auto = useRef({ betreff: "", text: "" });

  useEffect(() => {
    let aktiv = true;
    antwortVorschlagAction(emailId)
      .then((r) => {
        if (!aktiv) return;
        if (!r.ok) return setFehler(r.fehler);
        setD(r);
        setDu(r.duStandard);
        const v = (r.duStandard ? r.du : r.sie) ?? r.sie;
        if (v) {
          auto.current = { betreff: v.betreff, text: v.text };
          setBetreff(v.betreff);
          setText(v.text);
        }
      })
      .catch(() => aktiv && setFehler("Vorschlag konnte nicht geladen werden."));
    return () => {
      aktiv = false;
    };
  }, [emailId]);

  function form(alsDu: boolean) {
    setDu(alsDu);
    const v = d && (alsDu ? d.du : d.sie);
    if (!v || betreff !== auto.current.betreff || text !== auto.current.text) return;
    auto.current = { betreff: v.betreff, text: v.text };
    setBetreff(v.betreff);
    setText(v.text);
  }

  function senden() {
    if (!d) return;
    if (d.loeschen && !confirm("Antwort senden und danach alle Daten des Kontakts löschen (Art. 17)?")) return;
    setFehler(null);
    start(async () => {
      const r = await antwortVorschlagSendenAction({ contactId, emailId, betreff, text }).catch(() => ({ ok: false as const, fehler: "Senden hat nicht geklappt." }));
      if (!r.ok) return setFehler(r.fehler);
      setErfolg(r.hinweis);
      router.refresh();
    });
  }

  const rahmen = "mt-3 space-y-2 rounded-[var(--radius-md)] border border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-3";
  if (erfolg) return <p className={cn(rahmen, "text-emerald-800")} data-antwortvorschlag-gesendet>{erfolg}</p>;
  if (!d) {
    return (
      <div className={rahmen} data-antwortvorschlag>
        <p className="text-xs text-[color:var(--muted)]">{fehler ?? "Antwortvorschlag wird erstellt …"}</p>
      </div>
    );
  }
  if (d.art === "abwesenheit" || d.beantwortet) return null;
  const vorlage = du ? d.du : d.sie;

  return (
    <div className={rahmen} data-antwortvorschlag={d.art}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold">Antwortvorschlag</span>
        <Badge tone={d.rechtlich || d.art === "abmahnung" ? "danger" : d.art === "positiv" ? "success" : "brand"}>{d.label}</Badge>
        {d.frist ? (
          <span className="text-xs text-[color:var(--muted)]">
            Frist {d.frist.intern} · gesetzlich {d.frist.gesetzlich}
          </span>
        ) : null}
        {vorlage ? (
          <div className="ml-auto inline-flex h-8 shrink-0 rounded-[var(--radius-md)] border border-[color:var(--border)] bg-white p-0.5 text-xs" role="group" aria-label="Ansprache">
            {[false, true].map((x) => (
              <button
                key={String(x)}
                type="button"
                aria-pressed={du === x}
                onClick={() => form(x)}
                className={cn("rounded-[calc(var(--radius-md)-2px)] px-2.5 font-medium", du === x ? "bg-[color:var(--brand)] text-white" : "text-[color:var(--muted)]")}
              >
                {x ? "Du" : "Sie"}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {d.hinweise.map((h) => (
        <p key={h} className={cn("text-xs", d.art === "abmahnung" ? "font-medium text-rose-700" : "text-amber-800")}>
          {h}
        </p>
      ))}
      {vorlage ? (
        <>
          <input className="input w-full text-sm" aria-label="Betreff" value={betreff} onChange={(e) => setBetreff(e.target.value)} maxLength={200} />
          <textarea className="input w-full text-sm" rows={7} aria-label="Antworttext" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="md" icon={Send} disabled={pending || !d.kanal || !text.trim()} onClick={senden} data-antwortvorschlag-senden>
              {pending ? "Wird gesendet …" : "Senden und erledigen"}
            </Button>
            <Button variant="ghost" size="sm" icon={Copy} onClick={() => navigator.clipboard?.writeText(`${betreff}\n\n${text}`)}>
              Kopieren
            </Button>
          </div>
          <p className="text-xs text-[color:var(--muted)]">{[d.kanalText, d.aktionen].filter(Boolean).join(" · ")}</p>
        </>
      ) : null}
      {fehler ? (
        <p className="text-xs text-rose-700" role="alert">
          {fehler}
        </p>
      ) : null}
    </div>
  );
}
