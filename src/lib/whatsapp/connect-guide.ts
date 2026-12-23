// Anleitung „WhatsApp verbinden“ für den Kundenbereich (Einrichtung + Hilfeseite).
// Drei Wege je nach Nummer: neue Nummer/Festnetz (empfohlen), Nummer aus der
// WhatsApp Business App (Coexistence) oder private WhatsApp-Nummer (abgeraten).
// Reine Daten, damit Einrichtung, Hilfeseite und Tests dieselben Texte nutzen.

export type ConnectPath = "neu" | "business" | "privat";

export const CONNECT_PATHS: ConnectPath[] = ["neu", "business", "privat"];

/** ?weg=… aus der URL (auch a/b/c) in einen Weg übersetzen; unbekannt → null. */
export function parseConnectPath(v: string | null | undefined): ConnectPath | null {
  const s = (v ?? "").trim().toLowerCase();
  if (s === "neu" || s === "a") return "neu";
  if (s === "business" || s === "b") return "business";
  if (s === "privat" || s === "c") return "privat";
  return null;
}

export type PathOption = {
  path: ConnectPath;
  label: string;
  hint: string;
};

export const PATH_OPTIONS: PathOption[] = [
  {
    path: "business",
    label: "Meine Nummer aus der WhatsApp Business App",
    hint: "Vorteil: Leads und Kunden kennen die Nummer schon, Sie schreiben weiter in der App. Bedingung: aktuelle App, Nummer seit mindestens etwa 7 Tagen in Nutzung.",
  },
  {
    path: "neu",
    label: "Eine neue Nummer oder Festnetz",
    hint: "Vorteil: Ihre berufliche Nummer und die Nummer des Assistenten bleiben getrennt. Bei Festnetz kommt der Code per Anruf.",
  },
  {
    path: "privat",
    label: "Meine private WhatsApp-Nummer",
    hint: "Geht nur, wenn Sie das WhatsApp-Konto darauf vorher löschen. Ihre Chats dort sind dann weg.",
  },
];

export type GuideStep = {
  title: string;
  /** Was der Kunde sieht bzw. tut. */
  text: string;
  /** Typischer Stolperstein mit Lösung (optional). */
  pitfall?: string;
  /** Wo der Schritt passiert – für die Farbe/Beschriftung im Kasten. */
  where: "app" | "mail" | "360dialog" | "meta" | "whatsapp";
  /** Bildschirmfoto aus einem echten Durchlauf (public/anleitung/whatsapp, Ole 15.11.2026). */
  image?: { src: string; alt: string };
  /** Passiert vor der Anmeldung bei 360dialog; in der Einladungsansicht schon erledigt. */
  beforeLogin?: boolean;
};

const IMG = "/anleitung/whatsapp";

export type PathGuide = {
  /** Kurzer Hinweis oben (Empfehlung oder Warnung). */
  intro: string;
  tone: "ok" | "info" | "warn";
  /** Darf der Kunde mit diesem Weg direkt starten? */
  canStart: boolean;
  checklist: string[];
  steps: GuideStep[];
  minutes: number;
};

const FB_LOGIN =
  "Ihren Facebook-Login mit Admin-Rechten im Meta-Unternehmensportfolio (Business Manager), also dort, wo auch Ihr Werbekonto liegt. So prüfen Sie es: business.facebook.com → Einstellungen → Personen → Ihr Name → Rolle „Vollzugriff“ (Admin). Kein Admin? Bitten Sie den Inhaber des Portfolios, Sie als Admin hinzuzufügen. Gibt es noch keins, legen Sie es unter business.facebook.com/overview an. Erst dann starten.";
/** Verifizierung des Portfolios (Ole, 15.11.2026, aus dem Durchlauf): fürs Verbinden nicht nötig. */
const VERIFIED =
  "Wissen, ob Ihr Portfolio verifiziert ist: business.facebook.com → Einstellungen → Sicherheitscenter → „Unternehmensverifizierung“. Zum Verbinden ist das nicht nötig. Ohne Verifizierung gelten bei Meta aber engere Grenzen, zum Beispiel beim Anzeigenamen und bei der Zahl der Nachrichten an neue Kontakte. Starten Sie die Verifizierung am besten parallel (Handelsregisterauszug oder Gewerbeanmeldung, Adresse, Telefon, Website mit Impressum), sie dauert meist einige Tage.";
/** Prüfpunkte, die fürs Verbinden nicht nötig sind: nur unter „Mehr anzeigen“ (Usability-Check 25.11.2026). */
export const NUR_IN_DETAILS: readonly string[] = [VERIFIED];
const MAILBOX = "Zugang zu Ihrem E-Mail-Postfach. Von unserem WhatsApp-Partner kommen eine Einladung und später ein Anmeldecode.";
/**
 * Firmengerät (Go-live-Prüfung 20./21.11.2026, Allianz-Generalvertretung): Auf Konzernrechnern und im Firmennetz sind
 * Facebook und das Fenster von Meta oft gesperrt. Gleicher Satz in der Vorprüfung von Meta- und WhatsApp-Schritt.
 */
export const FIRMENGERAET = "Nutzen Sie einen privaten Computer außerhalb des Firmennetzes. Auf Firmengeräten sind Facebook und das Meta-Fenster oft gesperrt.";
const DESKTOP = `Einen Computer statt des Handys. ${FIRMENGERAET} Erlauben Sie Pop-up-Fenster im Browser.`;

/**
 * Erster Prüfpunkt vor dem Verbinden (Go-live-Prüfung 20./21.11.2026): Eine Nummer läuft immer nur bei einem
 * WhatsApp-Anbieter. Hängt sie z. B. noch bei Superchat, muss der alte Anbieter sie erst freigeben.
 */
export const VORPRUEFUNG_ANBIETER =
  "Die Nummer ist bei keinem anderen WhatsApp-Anbieter (z. B. Superchat). Sonst lassen Sie sie dort zuerst freigeben, das kann einige Werktage dauern.";

// Ablauf wie im echten Durchlauf (Ole, 15.11.2026): Software → Einladung per E-Mail → Anmeldung bei 360dialog
// mit Code → Nummer und Frage „already on WhatsApp?“ → SMS-Code (bzw. später QR-Code) → „Meta Business Signup“
// → Fenster von Meta → zurück in die Software.

/** Start in der Software und Einladung von 360dialog (vor der Anmeldung). */
const INVITE: GuideStep[] = [
  {
    where: "app",
    beforeLogin: true,
    title: "In der Software starten",
    text: "In der Einrichtung beim Schritt „WhatsApp verbinden“ wählen Sie, welche Nummer Ihr Assistent nutzen soll, und tippen auf „Jetzt WhatsApp verbinden“. Wir legen dann Ihr Konto bei unserem WhatsApp-Partner für Sie an. Das ist kostenlos, die Nummer bleibt Ihre.",
  },
  {
    where: "mail",
    beforeLogin: true,
    title: "E-Mail unseres WhatsApp-Partners öffnen und Passwort festlegen",
    image: { src: `${IMG}/01-einladung.webp`, alt: "E-Mail unseres WhatsApp-Partners mit dem Knopf „Join 360Dialog Hub“" },
    text: "Unser WhatsApp-Partner schickt Ihnen eine E-Mail auf Englisch: Absender „360Dialog“ (no-reply@360dialog.com), Betreff „Join [Ihr Firmenname] on the 360Dialog Hub“. Klicken Sie dort auf „Join 360Dialog Hub“ und legen Sie ein Passwort fest. Zurück in der Software setzen Sie das Häkchen „Erledigt, ich habe mein Passwort festgelegt“.",
    pitfall:
      "Keine E-Mail da? Sehen Sie im Spam-Ordner nach. Bitte kein eigenes Konto über „Sign up“ registrieren, Ihr Konto ist schon angelegt. Hatten Sie mit dieser E-Mail schon ein Konto bei unserem WhatsApp-Partner, kommt keine Einladung: Dann melden Sie sich im nächsten Schritt mit Ihrem bisherigen Passwort an.",
  },
];

/** Anmeldung bei 360dialog mit Bestätigungscode per E-Mail, dann die Nummer. */
const LOGIN: GuideStep[] = [
  {
    where: "360dialog",
    title: "Beim WhatsApp-Partner anmelden („Log in“)",
    text: "In der Software tippen Sie auf „Weiter: WhatsApp verbinden“. Die Anmeldeseite unseres WhatsApp-Partners öffnet sich: E-Mail und Ihr neues Passwort eintragen und auf „Log in“ klicken.",
    pitfall:
      "Nicht mit Facebook oder Google anmelden und nicht „Sign up“ wählen: Das kann in einem alten oder fremden Konto landen (z. B. bei einem anderen Anbieter wie Superchat). Sehen Sie fremde Firmen oder Nummern oder werden Sie nach einem Tarif gefragt, brechen Sie ab und melden Sie sich bei uns. Starten Sie immer über den Knopf in der Software.",
  },
  {
    where: "360dialog",
    title: "Anmeldung mit Code bestätigen („Verify it's you“)",
    text: "Zur Sicherheit schickt unser WhatsApp-Partner eine zweite E-Mail mit einem Code. Tragen Sie den Code ein, setzen Sie auf Wunsch das Häkchen „Remember this device for 30 days“ und klicken Sie auf „Continue“.",
    pitfall: "Kein Code da? Sehen Sie im Spam-Ordner nach und warten Sie kurz, bevor Sie einen neuen Code anfordern.",
  },
  {
    where: "360dialog",
    title: "Nummer eingeben („Onboard new number“)",
    text: "Unter „Enter phone number“ ist als Land USA (+1) vorbelegt. Stellen Sie es auf Deutschland (+49) um und geben Sie die Nummer ohne führende 0 ein, zum Beispiel 151 23456789. Dann klicken Sie auf „Next“.",
    pitfall: "Klicken Sie nicht auf „Use Meta-provided number“. Ihr Assistent soll Ihre eigene Nummer nutzen.",
  },
];

/** 360dialog fragt „Is … already on WhatsApp?“. */
const numberQuestion = (answer: string, why: string): GuideStep => ({
  where: "360dialog",
  title: "Frage „Is … already on WhatsApp?“ beantworten",
  image: { src: `${IMG}/04-schon-bei-whatsapp.webp`, alt: "Unser WhatsApp-Partner fragt, ob die Nummer schon bei WhatsApp ist" },
  text: `Unser WhatsApp-Partner fragt, ob die Nummer schon bei WhatsApp ist. Zur Wahl stehen „No, It's not connected“ (neue Nummer oder Festnetz), „Yes, Personal app“ (normale WhatsApp-App), „Yes, Business app“ (WhatsApp Business App) und „Yes, Business API“ (bei einem anderen Anbieter). Sie wählen: „${answer}“.`,
  pitfall: why,
});

/** Code-Bestätigung bei 360dialog („Verify your phone number“), nur ohne WhatsApp Business App. */
const verifyStep = (extra: string): GuideStep => ({
  where: "360dialog",
  title: "Nummer mit Code bestätigen („Verify your phone number“)",
  text: "Wählen Sie „Text message (SMS)“ oder „Voice call“ (Anruf) und tippen Sie den 6-stelligen Code ein. Klicken Sie nicht auf „Skip verification and continue“.",
  pitfall: `Der Code kommt an die Nummer selbst (bei einer virtuellen Nummer im Nachrichten- bzw. Anrufprotokoll Ihres Anbieters). Festnetz oder keine SMS nach 2 Minuten? Wählen Sie „Voice call“, eine Ansage liest den Code vor. Fordern Sie den Code nicht mehrmals kurz hintereinander an, sonst sperrt Meta die Nummer für einige Stunden. ${extra}`,
});

/** „Meta Business Signup“ bei 360dialog und Anmeldung im Fenster von Meta. */
const META_START: GuideStep[] = [
  {
    where: "360dialog",
    title: "„Meta Business Signup“: auf „Embedded Signup“ klicken",
    image: { src: `${IMG}/06-meta-signup.webp`, alt: "Meta Business Signup mit dem Knopf „Embedded Signup“" },
    text: "Unser WhatsApp-Partner zeigt die Seite „Meta Business Signup“ mit vier Schritten: Konto verbinden, WhatsApp-Nummer hinzufügen, Unternehmen auswählen, Freigabe prüfen. Beim zweiten Schritt steht der Hinweis, nicht „Display Name only“ zu wählen. Klicken Sie unten rechts auf „Embedded Signup“, dann öffnet sich ein Fenster von Meta.",
    pitfall: "Kein Fenster zu sehen? Der Browser hat das Pop-up blockiert. Erlauben Sie Pop-ups für die Seite und klicken Sie noch einmal.",
  },
  {
    where: "meta",
    title: "Mit Meta verbinden („Continue“)",
    text: "Im Fenster steht „Facebook Login for Business“ und „Seamlessly connect your account to 360Dialog“. Melden Sie sich falls nötig mit Ihrem Facebook-Login an und klicken Sie auf „Continue“.",
  },
];

/** „Add your WhatsApp phone number“ im Fenster von Meta. */
const metaNumber = (pitfall: string): GuideStep => ({
  where: "meta",
  title: "Nummer bestätigen („Add your WhatsApp phone number“)",
  text: "Ihre Nummer ist schon ausgewählt. Prüfen Sie sie kurz und klicken Sie auf „Next“.",
  pitfall,
});

/** Portfolio, neues WhatsApp-Konto, Angaben, Freigabe und die zwei Häkchen. */
const META_END: GuideStep[] = [
  {
    where: "meta",
    title: "Portfolio wählen und WhatsApp-Konto anlegen",
    text: "Unter „Select the business assets to share with 360dialog“ wählen Sie bei „Business portfolio“ Ihr eigenes Unternehmensportfolio, meist dasselbe wie für Ihr Werbekonto. Bei „WhatsApp account“ wählen Sie „Create a WhatsApp account“. Dann klicken Sie auf „Next“.",
    pitfall:
      "Ihr Portfolio fehlt in der Liste? Dann sind Sie dort kein Admin. Lassen Sie sich Admin-Rechte geben. Meta schlägt manchmal ein anderes Portfolio vor, in dem Sie nur mitarbeiten: bitte genau prüfen, die Auswahl lässt sich später nicht mehr ändern.",
  },
  {
    where: "meta",
    title: "Angaben zum Unternehmen („Enter business information“)",
    text: "Name wie in Ihrem Impressum, Kategorie zum Beispiel „Professional Services“ oder „Finance“, Land „Germany“, die Website ist freiwillig. Bei der Zeitzone schlägt Meta oft eine andere vor (z. B. Europe/Vienna): Wählen Sie „Europe/Berlin“. Dann klicken Sie auf „Next“.",
  },
  {
    where: "meta",
    title: "Freigabe prüfen („Confirm“)",
    text: "Unter „Review what you'll share with 360dialog“ stehen Ihr Unternehmen, das WhatsApp-Konto und das Nachrichtenkonto. Prüfen Sie, dass überall Ihr eigener Firmenname steht. „Access your Facebook ads and related stats“ steht immer dabei und ändert nichts an Ihren Anzeigen. Dann klicken Sie auf „Confirm“.",
    pitfall: "Meldung „This phone number belongs to another business“? Die Nummer hängt schon in einem anderen Meta-Portfolio. Entfernen Sie sie dort oder nehmen Sie eine andere Nummer.",
  },
  {
    where: "meta",
    title: "Zum Schluss: zwei Häkchen entfernen („Finish“)",
    text: "Meta zeigt „Your account is connected to 360Dialog“. Unter „Improve your experience“ entfernen Sie beide Häkchen: „Instruct Meta to automatically identify order and lead events“ und „Share Cloud API events“. So geben Sie keine Daten aus Ihren Gesprächen für Werbezwecke an Meta weiter. Dann klicken Sie auf „Finish“.",
  },
];

const BACK: GuideStep = {
  where: "app",
  title: "Zurück in der Software: „Fast geschafft“",
  text: "Das Fenster schließt sich und Sie kommen automatisch zurück. Dort steht „Fast geschafft: Ihre Nummer wird bei WhatsApp noch eingerichtet“. Nach wenigen Minuten wechselt die Anzeige von selbst auf „Verbunden“. Meta prüft Ihr Konto zusätzlich, meist innerhalb von 24 Stunden. Sie müssen dafür nichts tun.",
  pitfall:
    "Steht nach etwa 10 Minuten noch nicht „Verbunden“ da? Tippen Sie auf „Verbindung prüfen“. Zeigt die Seite des WhatsApp-Partners „Choose a plan“ oder „Pending Activation“, kaufen Sie nichts: Schließen Sie das Fenster und schreiben Sie uns kurz, wir schalten die Nummer frei.",
};

const NOT_DISPLAY_NAME = "Wählen Sie nicht „Display Name only“, sonst wird die Nummer nicht verbunden.";

export const GUIDES: Record<ConnectPath, PathGuide> = {
  neu: {
    intro: "Die neue Nummer gehört ab jetzt Ihrem Assistenten. Ihre bisherige Nummer bleibt unverändert.",
    tone: "ok",
    canStart: true,
    minutes: 10,
    checklist: [FB_LOGIN, VERIFIED, MAILBOX, "Das Telefon zur Nummer, für den Bestätigungscode. Bei Festnetz kommt der Code per Anruf.", DESKTOP, "Etwa 10 Minuten Zeit."],
    steps: [
      ...INVITE,
      ...LOGIN,
      numberQuestion("No, It's not connected", "Die Nummer läuft doch schon in einer WhatsApp-App? Dann wählen Sie in der Software den passenden Weg."),
      verifyStep("Meldung „Nummer wird bereits verwendet“? Dann läuft die Nummer doch schon in WhatsApp. Wählen Sie in der Software den passenden Weg."),
      ...META_START,
      metaNumber(NOT_DISPLAY_NAME),
      ...META_END,
      BACK,
    ],
  },
  business: {
    intro:
      "Sie behalten Ihre WhatsApp Business App und schreiben dort weiter. Ihre bestehenden Chats bleiben privat. Der Assistent schreibt nur Leads an, die über performancegrowth kommen. Schreiben Sie einem Lead selbst in der App, hält sich der Assistent in diesem Gespräch zurück.",
    tone: "info",
    canStart: true,
    minutes: 10,
    checklist: [
      FB_LOGIN,
      VERIFIED,
      MAILBOX,
      "Ihr Handy mit der aktuellen WhatsApp Business App, nur zum Scannen eines QR-Codes.",
      "Die Nummer sollte schon mindestens etwa 7 Tage in der WhatsApp Business App genutzt werden.",
      DESKTOP,
      "Etwa 10 Minuten Zeit.",
    ],
    steps: [
      ...INVITE,
      ...LOGIN,
      numberQuestion(
        "Yes, Business app",
        "Wählen Sie nicht „No, It's not connected“, sonst schlägt die Bestätigung fehl. Läuft die Nummer nicht in der App, sondern bei einem anderen Anbieter (z. B. Superchat), brechen Sie ab: Der Anbieter muss sie zuerst freigeben.",
      ),
      ...META_START,
      metaNumber(`${NOT_DISPLAY_NAME} Tippen Sie die Nummer nicht neu ein und wählen Sie keine neue Nummer, sonst klappt die Verbindung mit der WhatsApp Business App nicht.`),
      {
        where: "whatsapp",
        title: "QR-Code mit der WhatsApp Business App scannen",
        text: "Statt eines Codes per SMS verbinden Sie die Nummer mit einem QR-Code: Sie bekommen in der WhatsApp Business App auf Ihrem Handy eine Nachricht. Tippen Sie darauf und scannen Sie den QR-Code auf dem Bildschirm. Den bisherigen Chatverlauf müssen Sie dabei nicht teilen, wir übernehmen ihn ohnehin nicht.",
        pitfall: "Keine Nachricht bekommen? App aktualisieren und öffnen, dann den Schritt im Fenster von Meta wiederholen.",
      },
      ...META_END,
      BACK,
    ],
  },
  privat: {
    intro:
      "Eine Nummer aus der normalen WhatsApp-App lässt sich nur verbinden, wenn Sie das WhatsApp-Konto darauf vorher löschen. Ihre Chats dort sind dann weg. Alternative: Stellen Sie die Nummer kostenlos auf WhatsApp Business um. Ihre Chats bleiben dabei erhalten. Danach wählen Sie oben „Meine Nummer aus der WhatsApp Business App“.",
    tone: "warn",
    canStart: true,
    minutes: 15,
    checklist: [
      "Wichtige Chats vorher sichern, falls Sie die Nummer wirklich löschen wollen.",
      FB_LOGIN,
      VERIFIED,
      MAILBOX,
      "Das Telefon zur Nummer, für den Bestätigungscode.",
      DESKTOP,
    ],
    steps: [
      {
        where: "whatsapp",
        beforeLogin: true,
        title: "WhatsApp-Konto auf der Nummer löschen",
        text: "In WhatsApp unter Einstellungen → Konto → „Konto löschen“. Danach einige Minuten warten.",
        pitfall: "Das lässt sich nicht rückgängig machen. Wenn Sie die Chats behalten wollen, nehmen Sie lieber den Weg über WhatsApp Business.",
      },
      ...INVITE,
      ...LOGIN,
      numberQuestion("No, It's not connected", "Das WhatsApp-Konto auf der Nummer muss vorher gelöscht sein, sonst schlägt die Bestätigung fehl."),
      verifyStep("Meldung „Nummer wird bereits verwendet“? Das WhatsApp-Konto ist noch nicht gelöscht. Etwas warten und erneut versuchen."),
      ...META_START,
      metaNumber(NOT_DISPLAY_NAME),
      ...META_END,
      BACK,
    ],
  },
};

/** Schritte ab der Anmeldung bei 360dialog (Ansicht nach der Einladung, Passwort ist schon festgelegt). */
export function stepsAfterInvite(path: ConnectPath): GuideStep[] {
  return GUIDES[path].steps.filter((s) => !s.beforeLogin);
}

/** Prüfpunkte, die nur beim Einladungs-Weg gelten (Meta-Fenster bei uns: keine E-Mail von 360dialog). */
export const NUR_EINLADUNG: readonly string[] = [MAILBOX];

/**
 * Schritte beim Meta-Fenster bei uns (Embedded Signup, lib/whatsapp/meta-signup.ts): keine Einladung, keine Anmeldung bei
 * 360dialog. Kurz und ohne Bildschirmfotos, weil Meta die Fenster je nach Konto leicht anders zeigt.
 */
export function metaFensterSteps(path: ConnectPath): GuideStep[] {
  const nummer: GuideStep =
    path === "business"
      ? {
          where: "whatsapp",
          title: "Nummer aus der WhatsApp Business App wählen und QR-Code scannen",
          text: "Wählen Sie Ihre bestehende Nummer. In der WhatsApp Business App auf Ihrem Handy kommt eine Nachricht: Tippen Sie darauf und scannen Sie den QR-Code auf dem Bildschirm. Den Chatverlauf müssen Sie nicht teilen.",
          pitfall: "Keine Nachricht bekommen? App aktualisieren und öffnen, dann den Schritt im Fenster wiederholen.",
        }
      : {
          where: "meta",
          title: "Nummer eingeben und mit Code bestätigen",
          text: "Land Deutschland (+49), Nummer ohne führende 0. Den Code bekommen Sie per SMS oder Anruf (bei Festnetz per Anruf).",
          pitfall: `${NOT_DISPLAY_NAME} Fordern Sie den Code nicht mehrmals kurz hintereinander an, sonst sperrt Meta die Nummer für einige Stunden.`,
        };
  return [
    ...(path === "privat" ? GUIDES.privat.steps.filter((s) => s.where === "whatsapp" && s.beforeLogin) : []),
    { where: "app", title: "Auf „Mit Facebook verbinden“ tippen", text: "Ein Fenster von Meta öffnet sich. Melden Sie sich mit Ihrem Facebook-Login an und klicken Sie auf „Weiter“." },
    {
      where: "meta",
      title: "Portfolio und WhatsApp-Konto wählen",
      text: "Wählen Sie Ihr eigenes Unternehmensportfolio, meist dasselbe wie für Ihr Werbekonto, und legen Sie ein neues WhatsApp-Konto an.",
      pitfall: "Ihr Portfolio fehlt? Dann sind Sie dort kein Admin. Lassen Sie sich Admin-Rechte geben.",
    },
    nummer,
    {
      where: "meta",
      title: "Angaben prüfen und bestätigen",
      text: "Name wie im Impressum, Zeitzone „Europe/Berlin“. Unter „Improve your experience“ entfernen Sie beide Häkchen, dann „Fertig“ bzw. „Finish“.",
    },
    {
      where: "app",
      title: "Zurück bei uns: „Fast geschafft“",
      text: "Das Fenster schließt sich von selbst. Nach wenigen Minuten steht hier „Verbunden“, Sie müssen nichts weiter tun.",
    },
  ];
}

/** Text zum Fehlerfall nach der Rückkehr: was tun. */
export const ERROR_HELP = [
  "Pop-up blockiert: im Browser für diese Seite erlauben und noch einmal verbinden.",
  "Portfolio nicht sichtbar: Sie brauchen Admin-Rechte im Meta-Unternehmensportfolio (prüfen unter business.facebook.com → Einstellungen → Personen).",
  "Keine E-Mail unseres WhatsApp-Partners: im Spam-Ordner nachsehen (Absender „360Dialog“, Betreff „Join … on the 360Dialog Hub“).",
  "Beim WhatsApp-Partner erscheinen fremde Firmen oder Nummern: Sie sind in einem alten Konto gelandet (z. B. über „Continue with Facebook“). Bitte nicht weitermachen und kurz bei uns melden.",
  "Meldung „This phone number belongs to another business“: Die Nummer hängt schon in einem anderen Meta-Portfolio. Dort entfernen oder eine andere Nummer nehmen.",
  "„Nummer wird bereits verwendet“: Die Nummer läuft noch in einer WhatsApp-App. Wählen Sie oben den passenden Weg.",
  "Der WhatsApp-Partner zeigt „Choose a plan“ oder „Pending Activation“: nichts kaufen, Fenster schließen und uns schreiben. Wir schalten die Nummer frei.",
  `Facebook oder das Fenster von Meta lädt nicht: ${FIRMENGERAET}`,
  "Die Nummer läuft noch bei einem anderen Anbieter (z. B. Superchat): Lassen Sie sie dort zuerst freigeben, dann noch einmal verbinden.",
];

// Weg „Meine Nummer läuft bei einem anderen Anbieter“ (Go-live-Prüfung 20./21.11.2026): kein eigener ConnectPath, weil
// hier noch nicht verbunden wird. Erst gibt der bisherige Anbieter die Nummer frei, dann verbinden wir gemeinsam.

export const ANBIETER_OPTION = {
  label: "Meine Nummer läuft bei einem anderen Anbieter",
  hint: "Zum Beispiel Superchat. Der Anbieter muss die Nummer zuerst freigeben, das kann einige Werktage dauern.",
};

export const ANBIETER_GUIDE = {
  intro: "Eine Nummer kann immer nur bei einem WhatsApp-Anbieter laufen. Wenn es schneller gehen soll, nehmen Sie für Ihren Assistenten eine neue Nummer.",
  steps: [
    {
      title: "Freigabe beim bisherigen Anbieter anfragen",
      text: "Schreiben Sie dem Support Ihres Anbieters: „Bitte geben Sie meine WhatsApp-Nummer für den Wechsel zu einem anderen Anbieter frei.“ Kündigen Sie den Vertrag dort erst, wenn die Nummer bei uns verbunden ist.",
    },
    {
      title: "Bestätigung abwarten",
      text: "Das kann einige Werktage dauern. Die übrigen Schritte der Einrichtung können Sie in der Zeit schon erledigen.",
    },
    {
      title: "Gemeinsam verbinden",
      text: "Buchen Sie den 15-Minuten-Hilfetermin für die Zeit nach der Freigabe. Wir verbinden die Nummer dann zusammen.",
    },
  ],
};

// Zusatzfrage beim Weg „WhatsApp Business App“: schon bei einem anderen Anbieter verbunden?

export type ProviderAnswer = "nein" | "ja" | "unklar";

export const PROVIDER_QUESTION = {
  question: "Ist die Nummer schon mit einem anderen Anbieter verbunden (z. B. Superchat, MessageBird, Charles, WATI)?",
  answers: [
    { value: "nein" as const, label: "Nein" },
    { value: "ja" as const, label: "Ja" },
    { value: "unklar" as const, label: "Weiß nicht" },
  ],
};

/**
 * Go-live-Prüfung 20./21.11.2026: Früher hieß es hier „vorher nichts kündigen oder löschen“ und es ging direkt los. Eine
 * Nummer läuft aber nur bei einem Anbieter, der bisherige muss sie zuerst freigeben. Darum kein Start, sondern der Weg
 * „Meine Nummer läuft bei einem anderen Anbieter“ (ANBIETER_GUIDE).
 */
export const PROVIDER_YES =
  "Dann muss Ihr bisheriger Anbieter die Nummer zuerst freigeben, das kann einige Werktage dauern. Möchten Sie ihn weiter nutzen, nehmen Sie für Ihren Assistenten eine zweite Nummer.";

export const PROVIDER_UNSURE = [
  "Sie bekommen eine Rechnung von einem WhatsApp-Tool oder haben dort einen Login.",
  "Ihre WhatsApp-Nachrichten kommen in einem Postfach im Browser an, nicht nur in der App auf dem Handy.",
  "Trifft beides nicht zu, ist die Nummer in der Regel nicht verbunden. Im Zweifel klären wir es im 15-Minuten-Hilfetermin.",
];

/** Darf der Kunde beim Business-Weg selbst starten? Nur, wenn die Nummer bei keinem anderen Anbieter hängt. */
export function businessCanStart(provider: ProviderAnswer | null): boolean {
  return provider === "nein";
}

/** Erster Satz eines Prüfpunkts für die kurze Liste; der ganze Text steht unter „Mehr anzeigen“. */
export function ersterSatz(t: string): string {
  const m = /^(.+?[A-Za-zÄÖÜäöüß)“\d]{2}[.!?])\s+[A-ZÄÖÜ„]/.exec(t);
  return m ? m[1] : t;
}
