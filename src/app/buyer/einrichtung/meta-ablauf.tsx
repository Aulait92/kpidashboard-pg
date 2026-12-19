"use client";

// „Meta-Konto freigeben“ Schritt für Schritt (Ole, 19.12.2026, Pfadlogik in lib/meta-ablauf.ts): je Bildschirm eine Frage
// (ein Tipp beantwortet und geht weiter) oder ein Handgriff bei Meta (großer Knopf zum richtigen Meta-Link, kurz was
// der Kunde dort sieht, dann bestätigen). Zum Schluss Werbekonto und Seite eintragen und den Zugriff prüfen.

import { useActionState, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, CheckCircle2, Copy, ExternalLink, Loader2, ShieldCheck } from "lucide-react";
import { buttonClass, inputClass } from "@/components/ui";
import { schrittHref } from "@/lib/einrichtung-ablauf";
import type { MetaAblauf, MetaTeil } from "@/lib/meta-ablauf";
import type { MetaCheck } from "@/lib/selbst-einrichtung";
import { checkMetaAccessAction, saveMetaSchrittAction, type MetaSetupState, type SetupState } from "./actions";
import { HAUPT, OPTION } from "./ablauf";
import { MetaCheckResult } from "./forms";

const NEBEN = buttonClass("secondary", "md", "h-auto min-h-[52px] w-full whitespace-normal py-3 text-base font-semibold");
const FELD = inputClass("h-12 text-base sm:h-12 sm:text-base");
const hier = (teil: MetaTeil) => schrittHref("metaAccess", teil);

type Option = { wert: string; titel: string; text?: string };
const JA_NEIN_UNKLAR = (ja = "Ja", nein = "Nein"): Option[] => [
  { wert: "ja", titel: ja },
  { wert: "nein", titel: nein, text: "Wir zeigen Ihnen, wie es geht." },
  { wert: "unklar", titel: "Weiß ich nicht", text: "Wir zeigen Ihnen, wo Sie nachsehen." },
];

/** Antworten je Frage bzw. Nachsehen-Bildschirm. */
const OPTIONEN: Partial<Record<MetaTeil, Option[]>> = {
  konto: [
    { wert: "ja", titel: "Ja, habe ich" },
    { wert: "nein", titel: "Nein, noch nicht", text: "Wir zeigen Ihnen, wie es geht." },
  ],
  zweiFaktor: [
    { wert: "ja", titel: "Ja, ist an" },
    { wert: "unklar", titel: "Weiß ich nicht", text: "Wir zeigen Ihnen, wo Sie nachsehen." },
    { wert: "nein", titel: "Nein", text: "Wir zeigen Ihnen, wie Sie sie einschalten." },
  ],
  business: JA_NEIN_UNKLAR(),
  "business-pruefen": [
    { wert: "ja", titel: "Ja, ist da" },
    { wert: "nein", titel: "Nein, ist keins da", text: "Dann legen wir es jetzt an." },
  ],
  seite: [
    { wert: "ja", titel: "Ja" },
    { wert: "nein", titel: "Nein, noch nicht", text: "Wir zeigen Ihnen, wie es geht." },
  ],
  werbekonto: JA_NEIN_UNKLAR(),
  "werbekonto-pruefen": [
    { wert: "ja", titel: "Ja, ein Werbekonto steht da" },
    { wert: "nein", titel: "Nein, die Liste ist leer", text: "Dann legen wir es jetzt an." },
  ],
  datensatz: JA_NEIN_UNKLAR(),
  admins: [
    { wert: "ja", titel: "Ja" },
    { wert: "nein", titel: "Nein, nur ich" },
    { wert: "unklar", titel: "Weiß ich nicht" },
  ],
};

/** Anleitungs-Bildschirme: Meta-Link, kurze Schritte, Bestätigung. */
type Anleitung = { link?: { href: string; label: string }; schritte: ReactNode[]; knopf: string };

function anleitung(teil: MetaTeil, a: MetaAblauf): Anleitung | null {
  const b = (s: string) => <b className="font-semibold">{s}</b>;
  switch (teil) {
    case "konto-anlegen":
      return {
        link: { href: "https://www.facebook.com/r.php", label: "Facebook-Konto anlegen" },
        schritte: [<>Vor- und Nachname, E-Mail oder Handynummer und ein Passwort eintragen.</>, <>Den Code bestätigen, den Meta Ihnen per E-Mail oder SMS schickt.</>],
        knopf: "Konto ist angelegt",
      };
    case "zweiFaktor-an":
      return {
        link: { href: "https://accountscenter.facebook.com/password_and_security", label: "Kontenübersicht öffnen" },
        schritte: [
          <>Sie sehen {b("Passwort und Sicherheit")}. Dort auf {b("Zweistufige Authentifizierung")} tippen und Ihr Konto wählen.</>,
          <>Eine Methode wählen, am einfachsten {b("SMS")}, und mit dem Code bestätigen.</>,
        ],
        knopf: "Ist eingeschaltet",
      };
    case "business-pruefen":
      return { link: { href: "https://business.facebook.com/overview", label: "Meta Business öffnen" }, schritte: [], knopf: "" };
    case "business-anlegen":
      return {
        link: { href: "https://business.facebook.com/overview", label: "Meta Business öffnen" },
        schritte: [
          <>Mit Ihrem privaten Facebook-Konto anmelden. Kunden sehen Ihr privates Profil nicht.</>,
          <>Auf {b("Business-Portfolio erstellen")} tippen: Name Ihrer Agentur, Ihr Name und Ihre geschäftliche E-Mail.</>,
          <>Die E-Mail von Meta öffnen und bestätigen.</>,
        ],
        knopf: "Business-Konto ist angelegt",
      };
    case "seite-anlegen":
      return {
        link: { href: "https://business.facebook.com/settings/pages", label: "Seiten bei Meta öffnen" },
        schritte: [
          <>Auf {b("Hinzufügen")} und dann auf {b("Neue Facebook-Seite erstellen")} tippen.</>,
          <>Name Ihrer Agentur und als Kategorie z. B. {b("Versicherungsagentur")} eintragen.</>,
          <>Ihr Logo als Profilbild hochladen und speichern.</>,
        ],
        knopf: "Seite ist angelegt",
      };
    case "seite-verbinden":
      return {
        link: { href: "https://business.facebook.com/settings/pages", label: "Seiten bei Meta öffnen" },
        schritte: [<>Auf {b("Hinzufügen")} und dann auf {b("Facebook-Seite hinzufügen")} tippen.</>, <>Name oder Adresse Ihrer Seite eingeben und bestätigen.</>],
        knopf: "Seite ist im Business-Konto",
      };
    case "werbekonto-pruefen":
      return { link: { href: "https://business.facebook.com/settings/ad-accounts", label: "Werbekonten öffnen" }, schritte: [], knopf: "" };
    case "werbekonto-anlegen":
      return {
        link: { href: "https://business.facebook.com/settings/ad-accounts", label: "Werbekonten öffnen" },
        schritte: [
          <>Auf {b("Hinzufügen")} und dann auf {b("Neues Werbekonto erstellen")} tippen.</>,
          <>Name eintragen, Währung {b("EUR")}, Zeitzone {b("Berlin")}.</>,
          <>Für {b("Mein Business")} wählen und erstellen.</>,
        ],
        knopf: "Werbekonto ist angelegt",
      };
    case "zahlung":
      return {
        link: { href: "https://business.facebook.com/billing_hub", label: "Abrechnung öffnen" },
        schritte: [<>Ihr Werbekonto wählen.</>, <>{b("Zahlungsmethode hinzufügen")} tippen und z. B. eine Kreditkarte eintragen.</>],
        knopf: "Zahlungsmethode ist hinterlegt",
      };
    case "datensatz-anlegen":
      return {
        link: { href: "https://business.facebook.com/events_manager2", label: "Events Manager öffnen" },
        schritte: [
          ...(a.datensatz === "unklar" ? [<>Steht links schon ein Datensatz, ist er da. Dann direkt bestätigen.</>] : []),
          <>Links auf {b("Datenquellen verbinden")} (oder {b("+")}) tippen und {b("Web")} wählen.</>,
          <>Einen Namen eingeben, z. B. den Ihrer Agentur, und erstellen.</>,
          <>
            Den Datensatz Ihrem Werbekonto zuordnen: in seinen Einstellungen oder unter {b("Business-Einstellungen → Datenquellen → Datensätze → Assets verbinden")}.
          </>,
        ],
        knopf: a.datensatz === "unklar" ? "Datensatz ist da" : "Datensatz ist angelegt",
      };
    case "partner-oeffnen":
      return {
        link: { href: "https://business.facebook.com/settings/partners", label: "Partner bei Meta öffnen" },
        schritte: [<>Sie sehen die Seite {b("Partner")}. Oben auf {b("Hinzufügen")} tippen.</>, <>{b("Einem Partner Zugriff auf deine Assets gewähren")} wählen.</>],
        knopf: "Fenster ist offen",
      };
    case "partner-id":
      return {
        schritte: [<>Im Feld {b("Business-ID des Partners")} unsere Business-ID einfügen.</>, <>Auf {b("Weiter")} tippen. Meta zeigt jetzt Ihre Konten zur Auswahl.</>],
        knopf: "ID ist eingegeben",
      };
    case "partner-werbekonto":
      return {
        schritte: [<>Links {b("Werbekonten")} wählen und Ihr Werbekonto anhaken.</>, <>Rechts {b("Kampagnen verwalten")} einschalten (oder volle Kontrolle).</>],
        knopf: "Werbekonto ist ausgewählt",
      };
    case "partner-seite":
      return {
        schritte: [
          <>Links {b("Seiten")} wählen und Ihre Facebook-Seite anhaken.</>,
          <>Rechts {b("Volle Kontrolle")} einschalten.</>,
          <>Wird Instagram angezeigt, das Konto ebenfalls auswählen.</>,
          <>Unten auf {b("Speichern")} tippen.</>,
        ],
        knopf: "Ist gespeichert",
      };
    case "partner-datensatz":
      return {
        schritte: [
          <>Links {b("Datensätze")} wählen und Ihren Datensatz (Pixel) anhaken.</>,
          <>Rechts {b("Verwalten")} bzw. volle Kontrolle einschalten.</>,
          <>Unten auf {b("Speichern")} tippen. Meta fragt eventuell nach Ihrem Passwort oder Code.</>,
        ],
        knopf: "Ist gespeichert",
      };
    case "admins-bestaetigen":
      return {
        link: a.admins === "unklar" ? { href: "https://business.facebook.com/settings/people", label: "Personen bei Meta ansehen" } : undefined,
        schritte: [
          ...(a.admins === "unklar" ? [<>Unter {b("Personen")} sehen Sie, wer außer Ihnen Admin ist. Sind Sie allein, ist nichts weiter zu tun.</>] : []),
          <>Sagen Sie dem anderen Admin jetzt kurz Bescheid.</>,
          <>Er bestätigt die Freigabe im Business Manager unter {b("Einstellungen → Anfragen")}.</>,
        ],
        knopf: "Ist erledigt",
      };
  }
  return null;
}

/** Ein Bildschirm des Ablaufs. `kopf` steht oben (Video, Hinweis), `hilfe` unter dem letzten Bildschirm. */
export function MetaSchritt({
  teil,
  ablauf,
  businessId,
  init,
  lastCheck,
  fertig,
  readOnly,
  kopf,
  hilfe,
}: {
  teil: MetaTeil;
  ablauf: MetaAblauf;
  businessId: string;
  init: { adAccount: string; page: string };
  lastCheck: MetaCheck | null;
  fertig: boolean;
  readOnly: boolean;
  kopf?: ReactNode;
  hilfe?: ReactNode;
}) {
  return (
    <div data-meta-teil={teil}>
      {kopf}
      {teil === "eintragen" ? (
        <>
          <MetaEintragen init={init} lastCheck={lastCheck} fertig={fertig} readOnly={readOnly} />
          {hilfe}
        </>
      ) : OPTIONEN[teil] ? (
        <>
          {anleitung(teil, ablauf)?.link ? <MetaLink {...anleitung(teil, ablauf)!.link!} primaer={false} /> : null}
          <MetaFrageForm teil={teil} optionen={OPTIONEN[teil]!} aktuell={aktuelleAntwort(teil, ablauf)} readOnly={readOnly} />
        </>
      ) : (
        <MetaAnleitung teil={teil} a={anleitung(teil, ablauf)!} businessId={businessId} readOnly={readOnly} />
      )}
      {teil !== "eintragen" && !fertig ? (
        <p className="mt-5 text-center">
          <Link href="/buyer/einrichtung#hilfetermin" className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-[color:var(--muted)] underline decoration-dotted underline-offset-2 hover:text-[color:var(--brand)]" data-meta-termin>
            Lieber gemeinsam im Termin
          </Link>
        </p>
      ) : null}
    </div>
  );
}

const aktuelleAntwort = (teil: MetaTeil, a: MetaAblauf): string | undefined => {
  if (teil === "business-pruefen") return (a.erledigt ?? []).includes(teil) ? a.business : undefined;
  if (teil === "werbekonto-pruefen") return (a.erledigt ?? []).includes(teil) ? a.werbekonto : undefined;
  return (a as Record<string, string | undefined>)[teil];
};

function Fehler({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="mt-3 text-sm font-medium text-rose-700">
      {text}
    </p>
  ) : null;
}

/** Frage: ein Tipp speichert und geht weiter. Gewählte Antwort weiß mit blauem Ring. */
function MetaFrageForm({ teil, optionen, aktuell, readOnly }: { teil: MetaTeil; optionen: Option[]; aktuell?: string; readOnly: boolean }) {
  const [state, action, pending] = useActionState<SetupState, FormData>(saveMetaSchrittAction, {});
  return (
    <form action={action} aria-busy={pending} className="mt-1">
      <input type="hidden" name="teil" value={teil} />
      <div className="grid gap-2" role="group" aria-label="Antwort">
        {optionen.map((o) => (
          <button key={o.wert} type="submit" name="wert" value={o.wert} disabled={pending || readOnly} aria-pressed={aktuell === o.wert} className={OPTION} data-option={o.wert}>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{o.titel}</span>
              {o.text ? <span className="mt-0.5 block text-sm text-[color:var(--muted)]">{o.text}</span> : null}
            </span>
            {aktuell === o.wert ? <Check className="h-5 w-5 shrink-0 text-[color:var(--brand)]" aria-hidden /> : null}
          </button>
        ))}
      </div>
      <Fehler text={state.error} />
    </form>
  );
}

/** Großer Knopf zum richtigen Meta-Link (neuer Tab). */
function MetaLink({ href, label, primaer, onOpen }: { href: string; label: string; primaer: boolean; onOpen?: () => void }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" onClick={onOpen} className={`${primaer ? HAUPT : NEBEN} mb-4 gap-2`} data-meta-link>
      {label} <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
    </a>
  );
}

/** Business-ID mit Kopierknopf. */
function BusinessId({ id }: { id: string }) {
  const [kopiert, setKopiert] = useState(false);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] bg-white px-4 py-3 shadow-[var(--shadow-sm)]" data-meta-business-id>
      <span className="grow">
        <span className="block text-sm text-[color:var(--muted)]">Unsere Business-ID</span>
        <span className="block select-all whitespace-nowrap text-lg font-semibold tabular-nums">{id}</span>
      </span>
      <button
        type="button"
        onClick={() => void navigator.clipboard?.writeText(id).then(() => setKopiert(true))}
        className={buttonClass("secondary", "md", "h-11 shrink-0 gap-1.5")}
        aria-live="polite"
      >
        {kopiert ? <Check className="h-4 w-4 text-[color:var(--success)]" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
        {kopiert ? "Kopiert" : "Kopieren"}
      </button>
    </div>
  );
}

/** Handgriff bei Meta: erst der Meta-Link als Hauptaktion, nach dem Öffnen die Bestätigung. */
function MetaAnleitung({ teil, a, businessId, readOnly }: { teil: MetaTeil; a: Anleitung; businessId: string; readOnly: boolean }) {
  const [state, action, pending] = useActionState<SetupState, FormData>(saveMetaSchrittAction, {});
  const [geoeffnet, setGeoeffnet] = useState(!a.link);
  return (
    <>
      {teil === "partner-id" ? <BusinessId id={businessId} /> : null}
      {a.link ? <MetaLink {...a.link} primaer={!geoeffnet} onOpen={() => setGeoeffnet(true)} /> : null}
      {a.schritte.length ? (
        <ol className="space-y-2.5 text-[15px] leading-relaxed" data-meta-schritte>
          {a.schritte.map((s, i) => (
            <li key={i} className="flex gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-[color:var(--brand-dark)] ring-1 ring-[color:var(--brand)]/20" aria-hidden>
                {i + 1}
              </span>
              <span className="min-w-0">{s}</span>
            </li>
          ))}
        </ol>
      ) : null}
      <form action={action} aria-busy={pending} className="mt-6 grid gap-2">
        <input type="hidden" name="teil" value={teil} />
        <button type="submit" disabled={pending || readOnly} className={`${geoeffnet ? HAUPT : NEBEN} gap-2`} data-meta-bestaetigen>
          {pending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Check className="h-5 w-5" aria-hidden />}
          {a.knopf}
        </button>
        {teil === "datensatz-anlegen" ? (
          <button type="submit" name="wert" value="spaeter" disabled={pending || readOnly} className={buttonClass("ghost", "md", "min-h-11 w-full text-[15px]")} data-meta-ohne-datensatz>
            Ohne Datensatz weiter, im Termin anlegen
          </button>
        ) : null}
        <Fehler text={state.error} />
      </form>
    </>
  );
}

/** Letzter Bildschirm: Werbekonto und Seite eintragen, Zugriff prüfen (bestehende Prüfung checkMetaAccess). */
function MetaEintragen({ init, lastCheck, fertig, readOnly }: { init: { adAccount: string; page: string }; lastCheck: MetaCheck | null; fertig: boolean; readOnly: boolean }) {
  const [state, action, pending] = useActionState<MetaSetupState, FormData>(checkMetaAccessAction, {});
  const check = state.check ?? lastCheck;
  const ok = fertig || !!state.ok || !!check?.ok;
  const geprueft = !!state.check || !!state.error;
  // Eingaben bleiben nach dem Prüfen stehen (das Formular setzt sich sonst zurück)
  const [ad, setAd] = useState(init.adAccount);
  const [seite, setSeite] = useState(init.page);
  return (
    <form action={action} aria-busy={pending} data-meta-form>
      <label className="block text-[15px] font-medium" htmlFor="adAccount">
        Werbekonto-ID
      </label>
      <input id="adAccount" name="adAccount" className={`${FELD} mt-1.5`} placeholder="act_123456789012345" value={ad} onChange={(e) => setAd(e.target.value)} autoComplete="off" spellCheck={false} />
      {/* IDs am einfachsten aus dem Business Manager (Ole, 19.12.2026) */}
      <p className="mt-1.5 text-sm text-[color:var(--muted)]">
        In den{" "}
        <a href="https://business.facebook.com/settings/ad-accounts" target="_blank" rel="noreferrer" className="font-medium text-[color:var(--brand)] underline">
          Business-Einstellungen → Werbekonten
        </a>{" "}
        Ihr Konto antippen. Die ID steht direkt unter dem Namen.
      </p>
      <label className="mt-5 block text-[15px] font-medium" htmlFor="page">
        Facebook-Seite
      </label>
      <input id="page" name="page" className={`${FELD} mt-1.5`} placeholder="Seiten-ID oder facebook.com/ihre-agentur" value={seite} onChange={(e) => setSeite(e.target.value)} autoComplete="off" spellCheck={false} />
      <p className="mt-1.5 text-sm text-[color:var(--muted)]">
        In den{" "}
        <a href="https://business.facebook.com/settings/pages" target="_blank" rel="noreferrer" className="font-medium text-[color:var(--brand)] underline">
          Business-Einstellungen → Seiten
        </a>{" "}
        Ihre Seite antippen und die ID kopieren. Die Adresse der Seite geht auch.
      </p>
      <button type="submit" disabled={pending || readOnly} className={`${ok ? NEBEN : HAUPT} mt-6 gap-2`} data-meta-pruefen>
        {pending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <ShieldCheck className="h-5 w-5" aria-hidden />}
        {ok ? "Noch einmal prüfen" : "Zugriff prüfen"}
      </button>
      <div aria-live="polite">
        {state.message ? (
          <p className="mt-4 flex items-start gap-2 text-[15px] font-medium text-[color:var(--success)]">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden /> {state.message}
          </p>
        ) : null}
        <Fehler text={state.error} />
        {state.hinweis ? (
          <p className="mt-4 rounded-[var(--radius-md)] bg-white px-4 py-3 text-[15px] shadow-[var(--shadow-sm)]" data-meta-anfrage>
            {state.hinweis}
          </p>
        ) : null}
        {check ? (
          <div className="mt-4 overflow-hidden rounded-[var(--radius-md)] bg-white">
            <MetaCheckResult check={check} />
          </div>
        ) : null}
      </div>
      {ok ? (
        <Link href="/buyer/einrichtung" className={`${HAUPT} mt-4`} data-meta-fertig>
          Zur Übersicht
        </Link>
      ) : check || geprueft ? (
        <div className="mt-4 grid gap-1 text-[15px]">
          <Link href={hier("partner-oeffnen")} className="inline-flex min-h-11 items-center font-semibold text-[color:var(--brand)]" data-meta-nochmal>
            Freigabe noch einmal Schritt für Schritt
          </Link>
        </div>
      ) : null}
    </form>
  );
}
