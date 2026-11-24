// Lage erkennen im Vertriebs-CRM (Ole, 24.11.2026): Regeln, Texte je Lage (Sie/Du, ohne Gedankenstriche), A/B-Vermerk.
import { describe, expect, it } from "vitest";
import {
  LAGE_ARTEN,
  erkenneLage,
  klein,
  lageAusNotiz,
  lageErlaubtTerminVorlage,
  lageText,
  lageVermerk,
  lageWhatsApp,
  lageZuteilung,
  videoThema,
  type Lage,
  type LageFakten,
} from "@/lib/vertrieb/lage";
import { neFassungAusNotiz } from "@/lib/vertrieb/nicht-erreicht";
import { hatGedankenstrich } from "@/lib/gedankenstriche";

const NOW = new Date("2026-11-24T10:00:00Z");
const tage = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
const LINK = "https://app.example.de/termin/erstgespraech?k=1";

const leer = (x: Partial<LageFakten> = {}): LageFakten => ({
  stage: "NICHT_ERREICHT",
  meetings: [],
  activities: [],
  offeneAufgaben: [],
  offers: [],
  emails: [],
  waEingehend: [],
  praesentationAufrufe: [],
  anfrageAm: null,
  neNachrichten: [],
  ...x,
});

describe("erkenneLage", () => {
  it("Lucas Walter: positive Antwort, Video per Instantly geschickt, Aufgabe „Nachfassen: Video angesehen?“", () => {
    const l = erkenneLage(
      leer({
        stage: "INTERESSE",
        emails: [
          { richtung: "IN", sentiment: "POSITIV", sentAt: tage(3), subject: "AW: Frage zur Neukundengewinnung", video: false },
          { richtung: "OUT", sentiment: null, sentAt: tage(2), subject: "AW: Frage zur Neukundengewinnung", video: true },
        ],
        activities: [{ outcome: "Antwort gesendet (Instantly)", occurredAt: tage(2) }],
        offeneAufgaben: ["Nachfassen: Video angesehen?"],
      }),
      NOW,
    );
    expect(l.art).toBe("video_geschickt");
    expect(l.hinweis).toBe("Video geschickt, noch nicht besprochen");
    expect(l.thema).toBe("zur Neukundengewinnung");
  });

  it("Video angesehen (Präsentation nach der Mail geöffnet)", () => {
    const l = erkenneLage(
      leer({ emails: [{ richtung: "OUT", sentiment: null, sentAt: tage(2), subject: null, video: true }], praesentationAufrufe: [tage(1)] }),
      NOW,
    );
    expect(l.art).toBe("video_gesehen");
    expect(l.hinweis).toContain("angesehen");
  });

  it("Termin geplant geht vor allem anderen", () => {
    const start = new Date("2026-11-26T09:00:00Z");
    const l = erkenneLage(
      leer({
        meetings: [{ startAt: start, status: "GEPLANT", verschiebenUrl: "https://x/verschieben" }],
        offers: [{ status: "sent", sentAt: tage(2), viewedAt: null, acceptedAt: null, createdAt: tage(2) }],
        neNachrichten: [tage(5), tage(1)],
      }),
      NOW,
    );
    expect(l.art).toBe("termin_geplant");
    expect(l.hinweis).toBe("Termin am Do 26.11. 10 Uhr geplant");
    expect(lageErlaubtTerminVorlage(l)).toBe(false);
  });

  it("Termin verpasst (nicht erschienen nach dem Termin)", () => {
    const l = erkenneLage(
      leer({ meetings: [{ startAt: tage(2), status: "GEPLANT" }], activities: [{ outcome: "Termin: nicht erschienen", occurredAt: tage(2) }] }),
      NOW,
    );
    expect(l.art).toBe("termin_verpasst");
    expect(l.hinweis).toMatch(/^Termin am .* verpasst$/);
  });

  it("Angebot offen: geöffnet bzw. nicht geöffnet, Tage seit dem Versand", () => {
    const offen = erkenneLage(leer({ offers: [{ status: "sent", sentAt: tage(5), viewedAt: null, acceptedAt: null, createdAt: tage(5), url: "https://x/angebot/t" }] }), NOW);
    expect(offen).toMatchObject({ art: "angebot_offen", tage: 5, hinweis: "Angebot offen seit 5 Tagen, noch nicht geöffnet" });
    const auf = erkenneLage(leer({ offers: [{ status: "viewed", sentAt: tage(1), viewedAt: tage(1), acceptedAt: null, createdAt: tage(1) }] }), NOW);
    expect(auf).toMatchObject({ art: "angebot_geoeffnet", hinweis: "Angebot offen seit gestern, geöffnet" });
    // Abgelehnt, angenommen, Test oder zu alt: kein offenes Angebot
    for (const o of [
      { status: "declined", sentAt: tage(3), viewedAt: null, acceptedAt: null, createdAt: tage(3) },
      { status: "accepted", sentAt: tage(3), viewedAt: tage(3), acceptedAt: tage(2), createdAt: tage(3) },
      { status: "sent", isTest: true, sentAt: tage(3), viewedAt: null, acceptedAt: null, createdAt: tage(3) },
      { status: "sent", sentAt: tage(80), viewedAt: null, acceptedAt: null, createdAt: tage(80) },
    ]) {
      expect(erkenneLage(leer({ offers: [o] }), NOW).art).toBe("allgemein");
    }
  });

  it("Mehrfach ohne Antwort: zwei Runden „Nicht erreicht“ (Mail und WhatsApp am selben Tag zählen einmal)", () => {
    expect(erkenneLage(leer({ neNachrichten: [tage(10), new Date(tage(10).getTime() + 60_000)] }), NOW).art).toBe("allgemein");
    const l = erkenneLage(leer({ neNachrichten: [tage(10), tage(3)] }), NOW);
    expect(l.art).toBe("letzter_versuch");
    // Antwort nach der ersten Runde: nur eine Runde ohne Antwort
    expect(erkenneLage(leer({ neNachrichten: [tage(10), tage(3)], waEingehend: [tage(8)] }), NOW).art).toBe("allgemein");
  });

  it("nach dem Termin, Bedenkzeit", () => {
    expect(erkenneLage(leer({ activities: [{ outcome: "Termin gehabt, Bedenkzeit", occurredAt: tage(4) }] }), NOW)).toMatchObject({ art: "nach_termin", bedenkzeit: true });
    expect(erkenneLage(leer({ meetings: [{ startAt: tage(5), status: "GEPLANT" }] }), NOW).art).toBe("nach_termin");
  });

  it("positive Antwort, beantwortet, später, Anfrage, allgemein", () => {
    const pos = { richtung: "IN" as const, sentiment: "POSITIV", sentAt: tage(2), subject: "AW: Hallo", video: false };
    expect(erkenneLage(leer({ emails: [pos] }), NOW).art).toBe("positive_antwort");
    expect(erkenneLage(leer({ emails: [pos, { richtung: "OUT", sentiment: null, sentAt: tage(1), subject: null, video: false }] }), NOW).art).toBe("mail_beantwortet");
    expect(erkenneLage(leer({ stage: "SPAETER" }), NOW).art).toBe("spaeter");
    expect(erkenneLage(leer({ anfrageAm: tage(3) }), NOW).art).toBe("anfrage");
    expect(erkenneLage(leer({ anfrageAm: tage(60) }), NOW).art).toBe("allgemein");
    expect(erkenneLage(leer(), NOW)).toMatchObject({ art: "allgemein", hinweis: "Kein besonderer Anlass, allgemeine Nachricht" });
  });
});

describe("videoThema", () => {
  it("liest das Thema aus dem Betreff", () => {
    expect(videoThema("AW: Frage zur Neukundengewinnung")).toBe("zur Neukundengewinnung");
    expect(videoThema("RE: AW: Ihr Video zum Terminservice")).toBe("zum Terminservice");
    expect(videoThema("Kurze Frage")).toBeNull();
    expect(videoThema(null)).toBeNull();
  });
});

// Je Lage ein Beispiel, das alle Texte erzeugt
const BEISPIELE: Lage[] = [
  { art: "termin_geplant", hinweis: "", termin: { startAt: new Date("2026-11-26T09:00:00Z"), verschiebenUrl: "https://x/verschieben" } },
  { art: "termin_verpasst", hinweis: "", termin: { startAt: tage(2), verschiebenUrl: null } },
  { art: "letzter_versuch", hinweis: "" },
  { art: "angebot_offen", hinweis: "", tage: 5, angebotUrl: "https://x/angebot/t" },
  { art: "angebot_geoeffnet", hinweis: "", tage: 1 },
  { art: "nach_termin", hinweis: "", bedenkzeit: true },
  { art: "video_gesehen", hinweis: "", thema: "zur Neukundengewinnung" },
  { art: "video_geschickt", hinweis: "", thema: null },
  { art: "mail_beantwortet", hinweis: "" },
  { art: "positive_antwort", hinweis: "" },
  { art: "spaeter", hinweis: "" },
  { art: "anfrage", hinweis: "" },
];

describe("lageText und lageWhatsApp", () => {
  it("deckt jede Lage außer „allgemein“ ab", () => {
    expect(BEISPIELE.map((l) => l.art).sort()).toEqual(LAGE_ARTEN.filter((x) => x !== "allgemein").sort());
    expect(lageText({ art: "allgemein", hinweis: "" }, { du: false, anlass: "nicht_erreicht", buchungslink: LINK })).toBeNull();
  });

  it("Beispiel Video: Bezug und Buchungsknopf, Fassung A mit Anrufversuch vorn, B am Ende", () => {
    const l = BEISPIELE[6];
    const a = lageText(l, { du: false, anlass: "nicht_erreicht", buchungslink: LINK, fassung: "a" })!;
    expect(a.paragraphs[0]).toBe("ich habe eben versucht, Sie anzurufen, leider ohne Erfolg.");
    expect(a.paragraphs[1]).toBe("Ich hatte Ihnen das Video zur Neukundengewinnung geschickt und wollte kurz hören, wie es Ihnen gefallen hat.");
    expect(a.button).toEqual({ label: "Termin aussuchen", url: LINK });
    const b = lageText(l, { du: false, anlass: "nicht_erreicht", buchungslink: LINK, fassung: "b" })!;
    expect(b.paragraphs[0]).toBe("ich hatte Ihnen das Video zur Neukundengewinnung geschickt und wollte kurz hören, wie es Ihnen gefallen hat.");
    expect(b.paragraphs.at(-1)).toBe("Ich hatte es eben auch kurz telefonisch versucht.");
    expect(b.subject).toBe(a.subject);
    const mail = lageText(l, { du: false, anlass: "mail", buchungslink: LINK })!;
    expect(mail.paragraphs.join(" ")).not.toMatch(/anzurufen|telefonisch/);
  });

  it("Angebot nicht geöffnet: Knopf „Angebot ansehen“; geplanter Termin: Knopf „Termin verschieben“", () => {
    expect(lageText(BEISPIELE[3], { du: false, anlass: "nicht_erreicht", buchungslink: LINK })!.button).toEqual({ label: "Angebot ansehen", url: "https://x/angebot/t" });
    expect(lageText(BEISPIELE[0], { du: true, anlass: "nicht_erreicht", buchungslink: LINK })!.button).toEqual({ label: "Termin verschieben", url: "https://x/verschieben" });
  });

  it("ohne Buchungslink kein Knopf, stattdessen Bitte um eine Zeit", () => {
    const t = lageText(BEISPIELE[7], { du: false, anlass: "nicht_erreicht", buchungslink: null })!;
    expect(t.button).toBeNull();
    expect(t.paragraphs.join(" ")).toContain("Antworten Sie mir gern mit einer Zeit");
  });

  it("alle Texte: keine Gedankenstriche, Sie-Form ohne du/dich/dir, Du-Form ohne Sie/Ihnen/Ihr", () => {
    const DU = /\b(du|dich|dir|dein|deine|deinen|deinem|deiner|such|antworte|magst|wolltest|kannst|hattest)\b/i;
    const SIE = /\b(Sie|Ihnen|Ihr|Ihre|Ihren|Ihrem|Ihrer|Ihres)\b/;
    for (const l of BEISPIELE) {
      for (const anlass of ["nicht_erreicht", "mail"] as const) {
        for (const fassung of ["a", "b"] as const) {
          for (const link of [LINK, null]) {
            const sie = lageText(l, { du: false, anlass, buchungslink: link, fassung })!;
            const du = lageText(l, { du: true, anlass, buchungslink: link, fassung })!;
            const waSie = lageWhatsApp(l, { du: false, anlass, buchungslink: link, fassung, anrede: "Herr Walter" })!;
            const waDu = lageWhatsApp(l, { du: true, anlass, buchungslink: link, fassung, anrede: "Lucas" })!;
            const sieText = [sie.subject, ...sie.paragraphs, waSie].join("\n");
            const duText = [du.subject, ...du.paragraphs, waDu].join("\n");
            expect(hatGedankenstrich(sieText), `${l.art} Sie`).toBe(false);
            expect(hatGedankenstrich(duText), `${l.art} Du`).toBe(false);
            expect(sieText.replace(/https?:\S+/g, ""), `${l.art} Sie`).not.toMatch(DU);
            expect(duText.replace(/https?:\S+/g, ""), `${l.art} Du`).not.toMatch(SIE);
            // Erster Absatz nach „Hallo Herr Weber,“ beginnt klein (außer mit Sie/Ihr)
            expect(sie.paragraphs[0][0], `${l.art} Anfang`).toMatch(/[a-zäöüS]/);
            expect(du.paragraphs[0][0], `${l.art} Anfang Du`).toMatch(/[a-zäöü]/);
            expect(waSie.startsWith("Guten Tag Herr Walter, hier ist Ole Kannapinn von performancegrowth.")).toBe(true);
            expect(waDu.startsWith("Hallo Lucas, hier ist Ole Kannapinn von performancegrowth.")).toBe(true);
            // Link nie direkt mit Punkt dahinter
            expect(waSie).not.toMatch(/https?:\S+\.(\s|$)/);
          }
        }
      }
    }
  });

  it("klein lässt Sie/Ihr groß", () => {
    expect(klein("Sie hatten sich gemeldet.")).toBe("Sie hatten sich gemeldet.");
    expect(klein("Ich hatte Ihnen")).toBe("ich hatte Ihnen");
    expect(klein("Du hattest")).toBe("du hattest");
  });
});

describe("A/B-Test „Nachfassen je Lage“", () => {
  it("Zuteilung fest je Kontakt und ungefähr hälftig", () => {
    expect(lageZuteilung("c1")).toBe(lageZuteilung("c1"));
    const n = Array.from({ length: 400 }, (_, i) => lageZuteilung(`kontakt-${i}`)).filter((f) => f === "b").length;
    expect(n).toBeGreaterThan(150);
    expect(n).toBeLessThan(250);
  });

  it("Vermerk wird gelesen und zählt nicht im Test „Nicht erreicht“", () => {
    const v = lageVermerk("video_geschickt", "b", { du: true, bearbeitet: true });
    expect(v).toBe("Lage video_geschickt, Lagefassung B, Du, bearbeitet");
    expect(lageAusNotiz(`An x@y.de, Betreff: Kurze Frage zum Video, ${v}`)).toEqual({ art: "video_geschickt", fassung: "b", bearbeitet: true });
    expect(lageAusNotiz("Vorlage pg_vertrieb_nicht_erreicht_v1, Lage angebot_offen, Lagefassung A")).toEqual({ art: "angebot_offen", fassung: "a", bearbeitet: false });
    expect(neFassungAusNotiz(v)).toBeNull();
    expect(lageAusNotiz("An x@y.de, Fassung A")).toBeNull();
    expect(lageAusNotiz("Lage unbekannt, Lagefassung A")).toBeNull();
  });
});
