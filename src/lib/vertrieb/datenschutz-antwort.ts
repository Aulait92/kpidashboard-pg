// Antwort auf eine Datenschutz- bzw. Rechtsanfrage aus dem Vertrieb, 1:1 auf die Forderungen der Mail zugeschnitten
// (Ole, 16.12.2026: „die Mail, die per Klick rausgeht, muss immer 1:1 auf seine Anforderungen aus der Mail angepasst
// sein“). Anlass: Herr Luh verlangte Widerspruch (alle Kanäle, auch Dritte), Auskunft mit Herkunft, Zweck,
// Rechtsgrundlage und Empfängern, danach Löschung mit schriftlicher Bestätigung; die Karte bot nur „Widerspruch
// bestätigen“. Reine Funktionen ohne Datenbank (Tests); Laden und Senden in lib/vertrieb/datenschutz-recht-server.ts.
//
//   anforderungenAus(text): was die Mail verlangt (Widerspruch, Auskunft, Löschung, Kanäle, Dritte, schriftliche
//     Bestätigung, Sperrliste nur zur Sperre, Unterlassungserklärung, Abmahnung).
//   vorlageAntwort(…): eine Mail in der Reihenfolge Widerspruch, Auskunft, Löschung; nur, was verlangt wurde, dazu immer
//     die Bestätigung, dass keine Werbung mehr kommt. Löschung: der Knopf löscht direkt nach dem Senden (Art. 17).

import { dsgvoAusAntwort, datumDe } from "@/lib/vertrieb/nie-kontaktieren";
import { eigenerText } from "@/lib/vertrieb/spaeter";
import {
  AUSKUNFT_RECHTSGRUNDLAGE,
  AUSKUNFT_ZWECK,
  DATENSCHUTZ_GRUSS,
  VERANTWORTLICHER,
  auskunftTeile,
  isoDe,
  ohneStriche,
  type AuskunftAkte,
  type Vorlage,
} from "@/lib/vertrieb/datenschutz-recht";

export type Anforderungen = {
  widerspruch: boolean;
  auskunft: boolean;
  loeschung: boolean;
  /** ausdrücklich genannte Kanäle, in fester Reihenfolge (E-Mail, Telefon, SMS, WhatsApp, Messenger, soziale Netzwerke, Post) */
  kanaele: string[];
  /** auch von uns beauftragte Dritte */
  dritte: boolean;
  /** Löschung bzw. Erledigung schriftlich bestätigen */
  bestaetigung: boolean;
  /** Sperrliste nur zur Sperre zulässig (wird ohnehin so gemacht und dann ausdrücklich bestätigt) */
  sperrlisteNurSperre: boolean;
  /** verlangt bzw. droht eine strafbewehrte Unterlassungserklärung an (nur Hinweis an Ole, nie in der Mail zusagen) */
  unterlassungserklaerung: boolean;
  /** Abmahnung bzw. rechtliche Drohung (Anwalt, Kanzlei, Aufsicht …) */
  abmahnung: boolean;
};

const KANAELE: { label: string; re: RegExp }[] = [
  { label: "E-Mail", re: /\be-?mails?\b|\belektronische\w* post\b/ },
  { label: "Telefon", re: /\btelefon\w*|\banruf\w*/ },
  { label: "SMS", re: /\bsms\b/ },
  { label: "WhatsApp", re: /\bwhats-?app\b/ },
  { label: "Messenger-Dienste", re: /\bmessenger\w*/ },
  { label: "soziale Netzwerke", re: /\bsozial\w* (netzwerk\w*|medien)|\bsocial media\b|\blinkedin\b|\bxing\b/ },
  { label: "Post", re: /\bpostweg\b|\bper post\b|\bbriefpost\b|\bbrief\w* per post/ },
];

const norm = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();

/** Forderungen aus der Mail (nur eigener Text, ohne Zitat unserer Mail und ohne Signatur). */
export function anforderungenAus(text: string | null | undefined, subject?: string | null): Anforderungen {
  const eigen = eigenerText(text);
  const t = norm(`${subject ?? ""}\n${eigen}`);
  const b = dsgvoAusAntwort(text, subject);
  // Kanäle nur in einer Aufzählung zur Kontaktaufnahme zählen, wenn mindestens zwei genannt sind (sonst ist „E-Mail“
  // nur der Weg, über den die Werbung kam): dann gilt der Widerspruch für alle genannten Wege
  const kanaele = KANAELE.filter((k) => k.re.test(t)).map((k) => k.label);
  return {
    widerspruch: true,
    auskunft: b.auskunft,
    loeschung: b.loeschen,
    kanaele: kanaele.length >= 2 ? kanaele : [],
    dritte: /\b(beauftragte\w*|beauftragten) dritte\w*|\bdritte\w* (in ihrem auftrag|im auftrag)|\bdurch dritte\b/.test(t),
    bestaetigung: /\bbestätig\w*/.test(t),
    sperrlisteNurSperre: /\bsperrliste|\bsperrvermerk|\bwerbesperre\b|\bblacklist\b|\bsperrung\b/.test(t),
    unterlassungserklaerung: /\bunterlassungs(- und verpflichtungs)?erklärung\b/.test(t),
    abmahnung: b.abmahnung,
  };
}

/** Kurze Liste für die Oberfläche („Erkannt: …“). */
export function anforderungenLabels(a: Anforderungen): string[] {
  return [
    a.kanaele.length ? `Widerspruch (${a.kanaele.join(", ")})` : "Widerspruch",
    a.dritte ? "auch Dritte" : null,
    a.auskunft ? "Auskunft (Art. 15)" : null,
    a.loeschung ? "Löschung (Art. 17)" : null,
    a.bestaetigung ? "schriftliche Bestätigung" : null,
  ].filter((x): x is string => !!x);
}

/** Hinweis an Ole vor dem Senden (nicht Teil der Mail) oder null. */
export function antwortHinweis(a: Anforderungen): string | null {
  if (a.abmahnung || a.unterlassungserklaerung) return "Droht mit rechtlichen Schritten: keine Unterlassungserklärung abgeben und nichts darüber hinaus zusagen. Die Antwort enthält nur, was er verlangt.";
  return null;
}

const liste = (teile: string[]) => (teile.length <= 1 ? teile.join("") : `${teile.slice(0, -1).join(", ")} und ${teile[teile.length - 1]}`);

export type AntwortOpts = {
  /** Akte für die Auskunft (null bei einer Hülle nach Art. 17) */
  akte: AuskunftAkte | null;
  /** gesperrt seit (YYYY-MM-DD) */
  gesperrtSeit: string | null;
  /** schon gelöscht am (Hülle) */
  geloeschtAm: Date | null;
  now: Date;
};

/** Eine Mail auf die Forderungen zugeschnitten (Reihenfolge Widerspruch, Auskunft, Löschung). */
export function vorlageAntwort(anrede: string, a: Anforderungen, o: AntwortOpts): Vorlage {
  const heute = datumDe(o.now);
  const seit = isoDe(o.gesperrtSeit);
  const auskunft = a.auskunft && !!o.akte && !o.geloeschtAm;
  const loeschen = a.loeschung || !!o.geloeschtAm;

  const verlangt = [
    a.kanaele.length || a.dritte ? "jeder weiteren Kontaktaufnahme widersprochen" : "der Werbung widersprochen",
    ...(a.auskunft ? ["Auskunft (Art. 15 DSGVO)"] : []),
    ...(a.loeschung ? ["Löschung (Art. 17 DSGVO)"] : []),
  ];
  const einleitung =
    verlangt.length === 1
      ? "Sie haben der Werbung widersprochen."
      : `Sie haben ${verlangt[0]} sowie ${liste(verlangt.slice(1))} verlangt. Ihre Forderungen beantworten wir hier vollständig.`;

  const widerspruch = [
    `Ihr Widerspruch ist umgesetzt. Ihre Adresse ist ${seit ? `seit ${seit} ` : ""}bei uns und in unserem E-Mail-System gesperrt.`,
    a.dritte ? "Weder wir noch von uns beauftragte Dritte nehmen Kontakt zu Ihnen auf." : "Wir nehmen keinen Kontakt mehr zu Ihnen auf.",
    a.kanaele.length ? `Das gilt für ${liste(a.kanaele)}.` : null,
    "Ihre Daten verarbeiten wir nicht zu Zwecken der Direktwerbung.",
  ]
    .filter(Boolean)
    .join(" ");

  const abschnitte: string[] = [anrede, einleitung, `Widerspruch\n${widerspruch}`];

  if (auskunft && o.akte) {
    const t = auskunftTeile(o.akte);
    abschnitte.push(
      [
        "Auskunft (Art. 15 DSGVO)",
        `1. Gespeicherte Daten\n${t.daten.join("\n")}`,
        `2. Herkunft\n${t.herkunft}`,
        `3. Zweck\n${AUSKUNFT_ZWECK}`,
        `4. Rechtsgrundlage\n${AUSKUNFT_RECHTSGRUNDLAGE} Nach Ihrem Widerspruch findet diese Verarbeitung nicht mehr statt.`,
        `5. Empfänger\n${t.empfaenger.join("\n")}\nEine Weitergabe an weitere Empfänger ist weder erfolgt noch geplant.`,
        loeschen
          ? "6. Ihre Rechte\nEine automatisierte Entscheidungsfindung findet nicht statt. Sie können sich bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO)."
          : "6. Ihre Rechte\nSie können Berichtigung (Art. 16), Löschung (Art. 17) und Einschränkung der Verarbeitung (Art. 18) verlangen. Eine automatisierte Entscheidungsfindung findet nicht statt. Sie können sich bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO).",
      ].join("\n\n"),
    );
  } else if (a.auskunft && o.geloeschtAm) {
    abschnitte.push(`Auskunft (Art. 15 DSGVO)\nIhre Daten haben wir bereits am ${datumDe(o.geloeschtAm)} gelöscht. Gespeichert ist nur noch der unten genannte Sperrvermerk.`);
  }

  if (loeschen) {
    const wann = o.geloeschtAm
      ? `Ihre personenbezogenen Daten haben wir am ${datumDe(o.geloeschtAm)} aus unseren Systemen und aus unserem E-Mail-System gelöscht.`
      : `${auskunft ? "Im Anschluss an diese Auskunft" : "Unmittelbar nach dieser Nachricht"} löschen wir heute, am ${heute}, sämtliche Ihrer personenbezogenen Daten aus unseren Systemen und aus unserem E-Mail-System.`;
    abschnitte.push(
      [
        "Löschung (Art. 17 DSGVO)",
        [
          wann,
          "Gespeichert bleibt allein ein Sperrvermerk in nicht lesbarer Form (ein Prüfwert Ihrer E-Mail-Adresse). Er dient ausschließlich dazu, eine erneute Kontaktaufnahme auszuschließen.",
          a.bestaetigung ? "Dieses Schreiben ist zugleich die schriftliche Bestätigung der Löschung." : null,
        ]
          .filter(Boolean)
          .join(" "),
      ].join("\n"),
    );
  }

  abschnitte.push("Sie erhalten von uns keine weitere Nachricht.");
  if (auskunft) abschnitte.push(`Verantwortlich: ${VERANTWORTLICHER}`);
  abschnitte.push(DATENSCHUTZ_GRUSS);

  const betreff = `Ihr Widerspruch${a.auskunft ? (a.loeschung ? ", Auskunft und Löschung" : " und Auskunft") : a.loeschung ? " und Löschung" : ": keine Werbung mehr"}`;
  return { betreff, text: ohneStriche(abschnitte.join("\n\n")) };
}
