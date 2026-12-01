"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { Check, ExternalLink, ImagePlus, Loader2, Plus, Sparkles, X } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { anzahlAnzeigen, anzeigenName, MAX_ANZEIGEN, MAX_BILDER, MAX_TEXTE, nameTeile, type TextVariante } from "@/lib/kampagnen/anzeige-hinzufuegen";
import type { BildKurz, GruppeKurz, VorlageKurz } from "@/lib/kampagnen/anzeige-hinzufuegen-server";
import { themaAusKurzname } from "@/lib/kampagnen/anzeige-ki";
import { anzeigeAktivierenAction, anzeigeKiFuellenAction, anzeigenAnlegenAction, type AnlegenState } from "./actions";

const feld = "mt-1 w-full rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 text-sm";
const LEER: TextVariante = { haupttext: "", ueberschrift: "", beschreibung: "" };

export function AnzeigeHinzufuegenForm({
  customerId,
  campaignId,
  kampagnenName,
  gruppen,
  vorlagen,
  bilder,
}: {
  customerId: string;
  campaignId: string;
  kampagnenName: string;
  gruppen: GruppeKurz[];
  vorlagen: VorlageKurz[];
  bilder: BildKurz[];
}) {
  const [state, action, pending] = useActionState<AnlegenState, FormData>(anzeigenAnlegenAction, {});
  const [vorlageId, setVorlageId] = useState(vorlagen[0].adId);
  const vorlage = vorlagen.find((v) => v.adId === vorlageId) ?? vorlagen[0];
  const [adSetId, setAdSetId] = useState(vorlage.adSetId);
  const [kurzname, setKurzname] = useState(vorlage.kurzname ?? "");
  const [texte, setTexte] = useState<TextVariante[]>([vorlage.text]);
  const [geaendert, setGeaendert] = useState(false);
  const [gewaehlt, setGewaehlt] = useState<string[]>(vorlage.bild ? [vorlage.bild] : []);
  const [dateien, setDateien] = useState<{ name: string; url: string }[]>([]);
  // „Mit KI füllen“: Thema (leer: aus dem Kurznamen), erzeugte Bilder zusätzlich zur Auswahl
  const [thema, setThema] = useState("");
  const [kiBilder, setKiBilder] = useState<BildKurz[]>([]);
  const [ki, setKi] = useState<{ hinweis?: string; error?: string }>({});
  const [kiLaeuft, kiStart] = useTransition();
  const produkt = vorlage.produkt ?? nameTeile(kampagnenName).produkt;
  const themaStandard = themaAusKurzname(kurzname || vorlage.kurzname, produkt);
  const kiFuellen = () =>
    kiStart(async () => {
      setKi({});
      const r = await anzeigeKiFuellenAction({ customerId, campaignId, vorlageAdId: vorlageId, kurzname, thema });
      if (r.error || !r.texte?.length) {
        setKi({ error: r.error ?? "Kein Vorschlag erhalten." });
        return;
      }
      setGeaendert(true);
      setTexte(r.texte.slice(0, MAX_TEXTE));
      const neu = r.bilder ?? [];
      setKiBilder((alt) => [...neu, ...alt.filter((b) => !neu.some((n) => n.ref === b.ref))]);
      // Erzeugte Bilder ersetzen die Auswahl; ohne Bilder bleibt die bisherige Auswahl
      if (neu.length) setGewaehlt(neu.slice(0, MAX_BILDER - dateien.length).map((b) => b.ref));
      setKi({ hinweis: r.hinweis ?? `${r.texte.length} Texte und ${neu.length} Bilder eingesetzt. Bitte prüfen.` });
    });
  const alleBilder = [...kiBilder, ...bilder.filter((b) => !kiBilder.some((k) => k.ref === b.ref))];

  // Vorlage gewechselt: Gruppe, Kurzname und (solange nichts geändert ist) Text und Bild der neuen Vorlage
  const vorlageWaehlen = (id: string) => {
    const v = vorlagen.find((x) => x.adId === id);
    if (!v) return;
    setVorlageId(id);
    setAdSetId(v.adSetId);
    setKurzname(v.kurzname ?? "");
    if (!geaendert) {
      setTexte([v.text]);
      setGewaehlt(v.bild ? [v.bild] : []);
    }
  };

  useEffect(() => () => dateien.forEach((d) => URL.revokeObjectURL(d.url)), [dateien]);
  // Nach dem Absenden leert React das Datei-Feld: Vorschau der hochgeladenen Bilder ebenfalls leeren
  const [letzterStand, setLetzterStand] = useState(state);
  if (letzterStand !== state) {
    setLetzterStand(state);
    setDateien([]);
  }

  const bildAnzahl = gewaehlt.length + dateien.length;
  const anzahl = anzahlAnzeigen(texte, bildAnzahl);
  const zuVieleBilder = bildAnzahl > MAX_BILDER;
  const beispiel = useMemo(() => anzeigenName({ produkt: vorlage.produkt ?? "Anzeige", kurzname: kurzname || vorlage.kurzname || "neu", variante: "t1-b1", jetzt: new Date() }), [vorlage, kurzname]);
  const textSetzen = (i: number, k: keyof TextVariante, wert: string) => {
    setGeaendert(true);
    setTexte((t) => t.map((x, j) => (j === i ? { ...x, [k]: wert } : x)));
  };
  const bildUmschalten = (ref: string) => {
    setGeaendert(true);
    setGewaehlt((g) => (g.includes(ref) ? g.filter((x) => x !== ref) : [...g, ref]));
  };

  return (
    <Card>
      <form action={action} className="space-y-5 p-4 text-sm sm:p-5">
        <input type="hidden" name="customerId" value={customerId} />
        <input type="hidden" name="campaignId" value={campaignId} />
        <input type="hidden" name="texte" value={JSON.stringify(texte)} />
        {gewaehlt.map((b) => (
          <input key={b} type="hidden" name="bild" value={b} />
        ))}

        <div className="space-y-3">
          <label className="block">
            <span className="font-medium">Wie Anzeige</span>
            <select name="vorlageAdId" value={vorlageId} onChange={(e) => vorlageWaehlen(e.target.value)} className={`${feld} h-10`}>
              {vorlagen.map((v) => (
                <option key={v.adId} value={v.adId}>
                  {v.name}
                  {v.status === "ACTIVE" ? "" : " (pausiert)"}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-[color:var(--muted)]">Formular, Knopf, Link und Tracking kommen aus dieser Anzeige.</span>
          </label>
          {gruppen.length > 1 ? (
            <label className="block">
              <span className="font-medium">Anzeigengruppe</span>
              <select name="adSetId" value={adSetId} onChange={(e) => setAdSetId(e.target.value)} className={`${feld} h-10`}>
                {gruppen.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                    {g.id === vorlage.adSetId ? " (wie Vorlage)" : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <input type="hidden" name="adSetId" value={adSetId} />
          )}
          <label className="block">
            <span className="font-medium">Kurzname</span>
            <input name="kurzname" value={kurzname} onChange={(e) => setKurzname(e.target.value)} placeholder="z. B. beitrag-gestiegen" className={`${feld} h-10`} />
            <span className="mt-1 block break-all text-xs text-[color:var(--muted)]">{beispiel}</span>
          </label>
          <div className="space-y-2 rounded-[var(--radius-sm)] bg-[color:var(--surface-sunken)] p-3">
            <label className="block">
              <span className="font-medium">Thema für die KI</span>
              <input value={thema} onChange={(e) => setThema(e.target.value)} placeholder={themaStandard} maxLength={160} className={`${feld} h-10`} />
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button type="button" variant="secondary" size="md" icon={kiLaeuft ? undefined : Sparkles} onClick={kiFuellen} disabled={kiLaeuft || pending} className="w-full sm:w-auto">
                {kiLaeuft ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {kiLaeuft ? "Erstellt Texte und Bilder …" : "Mit KI füllen"}
              </Button>
              <span className="text-xs text-[color:var(--muted)]">{kiLaeuft ? "Dauert etwa eine Minute." : "4 Texte und 3 Bilder, danach prüfen und anlegen."}</span>
            </div>
            {ki.error ? <p className="text-xs text-rose-700">{ki.error}</p> : null}
            {ki.hinweis ? <p className="text-xs text-emerald-800">{ki.hinweis}</p> : null}
          </div>
        </div>

        <fieldset className="space-y-3">
          <legend className="font-medium">Texte</legend>
          {texte.map((t, i) => (
            <div key={i} className="space-y-2 rounded-[var(--radius-sm)] border border-[color:var(--border)] p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[color:var(--muted)]">Text {i + 1}</span>
                {texte.length > 1 ? (
                  <button type="button" aria-label={`Text ${i + 1} entfernen`} onClick={() => setTexte((x) => x.filter((_, j) => j !== i))} className="-m-2 p-2 text-[color:var(--muted)] hover:text-[color:var(--foreground)]">
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
              <textarea aria-label="Haupttext" value={t.haupttext} onChange={(e) => textSetzen(i, "haupttext", e.target.value)} rows={4} placeholder="Haupttext" className={`${feld} py-2`} />
              <input aria-label="Überschrift" value={t.ueberschrift} onChange={(e) => textSetzen(i, "ueberschrift", e.target.value)} placeholder="Überschrift" className={`${feld} h-10`} />
              <input aria-label="Beschreibung" value={t.beschreibung} onChange={(e) => textSetzen(i, "beschreibung", e.target.value)} placeholder="Beschreibung (leer: wie Vorlage)" className={`${feld} h-10`} />
            </div>
          ))}
          {texte.length < MAX_TEXTE ? (
            <Button type="button" icon={Plus} onClick={() => setTexte((x) => [...x, { ...LEER }])}>
              Text hinzufügen
            </Button>
          ) : null}
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="font-medium">
            Bilder <span className="font-normal text-[color:var(--muted)]">{bildAnzahl} von höchstens {MAX_BILDER}</span>
          </legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {alleBilder.map((b) => {
              const an = gewaehlt.includes(b.ref);
              return (
                <button
                  key={b.ref}
                  type="button"
                  onClick={() => bildUmschalten(b.ref)}
                  aria-pressed={an}
                  title={b.ausAnzeige}
                  className={`relative aspect-square overflow-hidden rounded-[var(--radius-sm)] border-2 bg-[color:var(--surface-sunken)] ${an ? "border-[color:var(--brand)]" : "border-transparent opacity-70"}`}
                >
                  {b.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={b.thumbnail} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="p-1 text-[10px] text-[color:var(--muted)]">{b.ausAnzeige}</span>
                  )}
                  {an ? (
                    <span className="absolute right-1 top-1 rounded-full bg-[color:var(--brand)] p-0.5 text-white">
                      <Check className="h-3 w-3" />
                    </span>
                  ) : null}
                </button>
              );
            })}
            {dateien.map((d) => (
              <div key={d.url} className="relative aspect-square overflow-hidden rounded-[var(--radius-sm)] border-2 border-[color:var(--brand)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={d.url} alt={d.name} className="h-full w-full object-cover" />
              </div>
            ))}
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] border-2 border-dashed border-[color:var(--border)] text-xs text-[color:var(--muted)] hover:border-[color:var(--border-strong)]">
              <ImagePlus className="h-5 w-5" />
              Hochladen
              <input
                type="file"
                name="dateien"
                accept="image/jpeg,image/png"
                multiple
                className="sr-only"
                onChange={(e) => {
                  setGeaendert(true);
                  setDateien(Array.from(e.target.files ?? []).map((f) => ({ name: f.name, url: URL.createObjectURL(f) })));
                }}
              />
            </label>
          </div>
          {zuVieleBilder ? <p className="text-xs text-rose-700">Bitte höchstens {MAX_BILDER} Bilder wählen.</p> : null}
        </fieldset>

        {state.error ? <p className="rounded-[var(--radius-sm)] bg-rose-50 px-3 py-2 text-rose-700">{state.error}</p> : null}
        {state.angelegt?.length ? (
          <p className="rounded-[var(--radius-sm)] bg-emerald-50 px-3 py-2 text-emerald-800">
            {state.angelegt.length} {state.angelegt.length === 1 ? "Anzeige" : "Anzeigen"} pausiert angelegt. Vorschau und Aktivieren unter Angelegt.
          </p>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button type="submit" variant="primary" size="md" disabled={pending || anzahl === 0 || zuVieleBilder || anzahl > MAX_ANZEIGEN} className="w-full sm:w-auto">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {anzahl === 1 ? "1 Anzeige pausiert anlegen" : `${anzahl} Anzeigen pausiert anlegen`}
          </Button>
          <span className="text-xs text-[color:var(--muted)]">
            {texte.length > 1 || bildAnzahl > 1 ? `${anzahlAnzeigen(texte, 1)} Texte mal ${bildAnzahl} Bilder in ${kampagnenName}` : kampagnenName}
          </span>
        </div>
      </form>
    </Card>
  );
}

export type Angelegt = { adId: string; name: string; vorschau: string | null; manager: string | null; aktiviert: boolean; am: string };

const datum = (iso: string) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export function AngelegteListe({ customerId, eintraege }: { customerId: string; eintraege: Angelegt[] }) {
  if (!eintraege.length) return <p className="px-5 py-4 text-sm text-[color:var(--muted)]">Noch nichts angelegt.</p>;
  return (
    <ul className="divide-y divide-[color:var(--border)]">
      {eintraege.map((e) => (
        <AngelegtZeile key={e.adId} customerId={customerId} e={e} />
      ))}
    </ul>
  );
}

function AngelegtZeile({ customerId, e }: { customerId: string; e: Angelegt }) {
  const [frage, setFrage] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [aktiv, setAktiv] = useState(e.aktiviert);
  const [laeuft, start] = useTransition();
  const aktivieren = () =>
    start(async () => {
      const r = await anzeigeAktivierenAction(customerId, e.adId);
      if (r.ok) {
        setAktiv(true);
        setFrage(false);
        setFehler(null);
      } else setFehler(r.error ?? "Aktivieren fehlgeschlagen.");
    });
  return (
    <li className="space-y-2 px-4 py-3 text-sm sm:px-5">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 break-words font-medium">{e.name}</span>
        <Badge tone={aktiv ? "success" : "neutral"}>{aktiv ? "aktiviert" : "pausiert"}</Badge>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[color:var(--muted)]">
        <span>{datum(e.am)}</span>
        {e.vorschau ? (
          <a href={e.vorschau} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1 underline">
            Vorschau <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
        {e.manager ? (
          <a href={e.manager} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1 underline">
            Werbeanzeigenmanager <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
      </div>
      {aktiv ? null : frage ? (
        <div className="space-y-2 rounded-[var(--radius-sm)] bg-amber-50 p-3">
          <p className="text-amber-900">Anzeige jetzt schalten? Die Lernphase der Anzeigengruppe kann neu starten.</p>
          <div className="flex gap-2">
            <Button type="button" variant="primary" onClick={aktivieren} disabled={laeuft}>
              {laeuft ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Ja, aktivieren
            </Button>
            <Button type="button" variant="ghost" onClick={() => setFrage(false)} disabled={laeuft}>
              Abbrechen
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" onClick={() => setFrage(true)}>
          Aktivieren
        </Button>
      )}
      {fehler ? <p className="text-xs text-rose-700">{fehler}</p> : null}
    </li>
  );
}
