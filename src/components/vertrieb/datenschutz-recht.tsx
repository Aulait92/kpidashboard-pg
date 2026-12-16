"use client";

// Karte „Datenschutz und Recht“ in der Kontaktakte (Ole, 19.11.2026), alter und neuer Admin. Nur sichtbar, wenn der
// Kontakt einen Fall hat. Je Fall: Art, Eingang, Frist, Antwort, Löschung. Eine Hauptaktion: die passende Antwortvorlage
// als Entwurf öffnen, prüfen, senden. Seltenes (andere Vorlage, ohne Senden vermerken) im Entwurf bzw. unter „Mehr“.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Scale, Send } from "lucide-react";
import { Badge, Button, Card, CardHeader } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { rechtsBeantwortetAction, rechtsEntwurfAction, rechtsSendenAction } from "@/app/admin/vertrieb/datenschutz-actions";
import { ABMAHNUNG_HINWEIS, VORLAGEN, VORLAGE_LABEL, type VorlagenArt } from "@/lib/vertrieb/datenschutz-recht";

export type FallZeile = {
  fallId: string;
  art: "auskunft" | "loeschung" | "widerspruch" | "abmahnung";
  artLabel: string;
  eingang: string;
  frist: string;
  antwort: string | null;
  loeschung: string | null;
  status: "offen" | "ueberfaellig" | "beantwortet";
  /** Abmahnung mit offener Auskunftsaufgabe ohne eigenen Fall: zusätzlich „Auskunft (Art. 15)“ anbieten */
  auskunftOffen?: boolean;
};

const STATUS: Record<FallZeile["status"], { label: string; tone: "danger" | "warning" | "success" }> = {
  ueberfaellig: { label: "Frist überschritten", tone: "danger" },
  offen: { label: "offen", tone: "warning" },
  beantwortet: { label: "beantwortet", tone: "success" },
};

/** Passende Vorlage je Art (Abmahnung: keine, Ole gibt sie zur Prüfung weiter). */
// Eine Antwort auf alle Forderungen der Mail (Ole, 16.12.2026), statt einer Vorlage je Fall-Art
const VORLAGE_FUER: Record<FallZeile["art"], VorlagenArt | null> = { auskunft: "antwort", loeschung: "antwort", widerspruch: "antwort", abmahnung: null };
const NEU_LADEN = "Hat nicht geklappt. Falls die App gerade aktualisiert wurde: Seite neu laden und erneut versuchen.";

export function DatenschutzRechtKarte({ contactId, faelle }: { contactId: string; faelle: FallZeile[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [offen, setOffen] = useState<{ fallId: string; vorlage: VorlagenArt } | null>(null);
  const [entwurf, setEntwurf] = useState<{
    betreff: string;
    text: string;
    hinweis: string | null;
    sendbar: boolean;
    erkannt?: string[];
    loeschenNachSenden?: boolean;
  } | null>(null);
  const [anfrage, setAnfrage] = useState("");
  const [meldung, setMeldung] = useState<string | null>(null);
  const [erledigt, setErledigt] = useState<string | null>(null);

  const oeffnen = (fallId: string, vorlage: VorlagenArt, eingefuegt?: string) =>
    start(async () => {
      setMeldung(null);
      setErledigt(null);
      setEntwurf(null);
      setOffen({ fallId, vorlage });
      const r = await rechtsEntwurfAction(contactId, vorlage, eingefuegt ?? null).catch(() => ({ ok: false as const, fehler: NEU_LADEN }));
      if (r.ok) {
        setEntwurf({ betreff: r.betreff, text: r.text, hinweis: r.hinweis, sendbar: r.sendbar, erkannt: r.erkannt, loeschenNachSenden: r.loeschenNachSenden });
        if (r.anfrage !== undefined) setAnfrage(r.anfrage);
      } else setMeldung(r.fehler);
    });
  const senden = () =>
    offen &&
    entwurf &&
    (!entwurf.loeschenNachSenden || confirm("Senden und danach seine Daten löschen (Art. 17)? Der Sperrvermerk bleibt.")) &&
    start(async () => {
      const r = await rechtsSendenAction({ contactId, fallId: offen.fallId, vorlage: offen.vorlage, betreff: entwurf.betreff, text: entwurf.text, loeschen: !!entwurf.loeschenNachSenden }).catch(() => ({ ok: false as const, fehler: "Senden fehlgeschlagen. Falls die App gerade aktualisiert wurde: Text kopieren, Seite neu laden, erneut senden." }));
      if (r.ok) {
        setOffen(null);
        setErledigt(r.meldung ?? "Gesendet.");
        router.refresh();
      } else setMeldung(r.fehler);
    });
  const vermerken = (fallId: string) =>
    start(async () => {
      const r = await rechtsBeantwortetAction(contactId, fallId).catch(() => ({ ok: false as const, fehler: NEU_LADEN }));
      if (r.ok) {
        setOffen(null);
        router.refresh();
      } else setMeldung(r.fehler);
    });

  return (
    <Card id="datenschutz">
      <CardHeader title="Datenschutz und Recht" icon={Scale} count={faelle.length} />
      {erledigt ? <p className="mx-5 mt-3 rounded-[var(--radius-md)] bg-emerald-50 px-3 py-2 text-sm text-emerald-900" role="status">{erledigt}</p> : null}
      <ul className="divide-y divide-[color:var(--border)]" data-datenschutz-recht>
        {faelle.map((f) => {
          const vorlage = VORLAGE_FUER[f.art];
          return (
            <li key={f.fallId} className="space-y-2 px-5 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={f.art === "abmahnung" ? "danger" : "brand"}>{f.artLabel}</Badge>
                <Badge tone={STATUS[f.status].tone}>{STATUS[f.status].label}</Badge>
                <span className="text-xs text-[color:var(--muted)]">
                  Eingang {f.eingang} · {f.art === "abmahnung" ? "sofort" : `Frist ${f.frist}`}
                  {f.antwort ? ` · beantwortet ${f.antwort}` : ""}
                  {f.loeschung ? ` · gelöscht ${f.loeschung}` : ""}
                </span>
              </div>
              {f.art === "abmahnung" && f.status !== "beantwortet" ? <p className="font-medium text-rose-700">{ABMAHNUNG_HINWEIS}</p> : null}
              {f.status !== "beantwortet" ? (
                <div className="flex flex-wrap gap-2">
                  {vorlage ? (
                    <Button variant="primary" size="md" icon={Send} disabled={pending} onClick={() => oeffnen(f.fallId, vorlage)}>
                      {VORLAGE_LABEL[vorlage]}
                    </Button>
                  ) : (
                    <>
                      {f.auskunftOffen ? (
                        <Button variant="secondary" size="md" disabled={pending} onClick={() => oeffnen(f.fallId, "auskunft")}>
                          {VORLAGE_LABEL.auskunft}
                        </Button>
                      ) : null}
                      <Button variant="secondary" size="md" disabled={pending} onClick={() => confirm("Als erledigt vermerken? Nur, wenn die Prüfung abgeschlossen ist.") && vermerken(f.fallId)}>
                        Als erledigt vermerken
                      </Button>
                    </>
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <Sheet open={!!offen} onClose={() => setOffen(null)} title={offen ? VORLAGE_LABEL[offen.vorlage] : undefined}>
        <div className="space-y-3 p-5">
          {meldung ? <p className="rounded-[var(--radius-md)] bg-amber-50 px-3 py-2 text-sm text-amber-900">{meldung}</p> : null}
          {!entwurf && !meldung ? <p className="text-sm text-[color:var(--muted)]">Entwurf wird erstellt …</p> : null}
          {entwurf ? (
            <>
              {entwurf.erkannt?.length ? (
                <div className="flex flex-wrap items-center gap-1.5 text-xs" data-erkannt>
                  <span className="text-[color:var(--muted)]">Er verlangt:</span>
                  {entwurf.erkannt.map((e) => (
                    <Badge key={e} tone="brand">
                      {e}
                    </Badge>
                  ))}
                </div>
              ) : null}
              {entwurf.hinweis ? <p className="rounded-[var(--radius-md)] bg-amber-50 px-3 py-2 text-sm text-amber-900">{entwurf.hinweis}</p> : null}
              <input className="input" aria-label="Betreff" value={entwurf.betreff} onChange={(e) => setEntwurf({ ...entwurf, betreff: e.target.value })} />
              <textarea className="input" rows={14} style={{ minHeight: "16rem" }} aria-label="Text" value={entwurf.text} onChange={(e) => setEntwurf({ ...entwurf, text: e.target.value })} />
              <Button variant="primary" size="md" className="w-full" icon={Send} disabled={pending || !entwurf.sendbar} onClick={senden}>
                {entwurf.loeschenNachSenden ? "Senden und Daten löschen" : "Prüfen und senden"}
              </Button>
              {!entwurf.sendbar ? <p className="text-xs text-[color:var(--muted)]">Kein Instantly-Thread: Text kopieren, im Postfach antworten und dann vermerken.</p> : null}
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" icon={Copy} onClick={() => navigator.clipboard?.writeText(`${entwurf.betreff}\n\n${entwurf.text}`)}>
                  Kopieren
                </Button>
                {offen ? (
                  <Button variant="ghost" size="sm" disabled={pending} onClick={() => vermerken(offen.fallId)}>
                    Ohne Senden als beantwortet vermerken
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
          {offen?.vorlage === "antwort" ? (
            <details className="text-xs text-[color:var(--muted)]" open={!!entwurf && !anfrage}>
              <summary className="cursor-pointer">Seine Anfrage {anfrage ? "ansehen oder ändern" : "einfügen"}</summary>
              <div className="mt-2 space-y-2">
                <textarea className="input" rows={8} aria-label="Seine Anfrage" placeholder="Mail mit seinen Forderungen hier einfügen" value={anfrage} onChange={(e) => setAnfrage(e.target.value)} />
                <Button variant="secondary" size="sm" disabled={pending || !anfrage.trim()} onClick={() => oeffnen(offen.fallId, "antwort", anfrage)}>
                  Antwort neu erstellen
                </Button>
              </div>
            </details>
          ) : null}
          {offen ? (
            <details className="text-xs text-[color:var(--muted)]">
              <summary className="cursor-pointer">Andere Vorlage</summary>
              <div className="mt-2 flex flex-wrap gap-2">
                {VORLAGEN.filter((v) => v !== offen.vorlage).map((v) => (
                  <Button key={v} variant="secondary" size="sm" disabled={pending} onClick={() => oeffnen(offen.fallId, v)}>
                    {VORLAGE_LABEL[v]}
                  </Button>
                ))}
              </div>
            </details>
          ) : null}
        </div>
      </Sheet>
    </Card>
  );
}
