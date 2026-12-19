// Geführte Schritte Kalender und Postfach (Ole, 19.12.2026): Pfade, Wiedereinstieg, Signal-Iduna-/Allianz-Ausblendung,
// Fehler bei der Anmeldung = ohne Postfach.
import { describe, expect, it } from "vitest";
import {
  kalenderAntworten,
  kalenderNachbarn,
  kalenderOptionen,
  kalenderStart,
  kalenderTeile,
  kalenderTitel,
  kalenderWeg,
  testNoetig,
  videoNoetig,
  type KalenderLage,
} from "@/lib/kalender-ablauf";
import {
  gespeichertesProgramm,
  istSignalIdunaVertreter,
  mitOhnePostfach,
  postfachBildschirm,
  postfachEinrichtungZiel,
  postfachEntfaellt,
  postfachFehler,
  postfachRueckmeldung,
  programmVerbindbar,
} from "@/lib/postfach-ablauf";
import { mailBackCookie } from "@/lib/mail/oauth-routes";

const leer: KalenderLage = {
  gewaehlt: null,
  google: false,
  microsoft: false,
  app: false,
  allianz: false,
  ics: false,
  uebersprungen: false,
  zeitenOk: false,
  videoDa: false,
  testOk: false,
  live: false,
};
const lage = (x: Partial<KalenderLage>): KalenderLage => ({ ...leer, ...x });
const strich = /[–—]/;

describe("Kalender: Pfade", () => {
  it("ohne Antwort startet bei der Frage", () => {
    expect(kalenderStart(leer)).toBe("wahl");
    expect(kalenderWeg(leer)).toBeNull();
  });

  it("Google: Frage, verbinden, Zeiten; kein Video-Link und keine Test-Einladung", () => {
    expect(kalenderTeile(lage({ gewaehlt: "google" }))).toEqual(["wahl", "verbinden", "zeiten"]);
    expect(kalenderStart(lage({ gewaehlt: "google" }))).toBe("verbinden");
    const verbunden = lage({ gewaehlt: "google", google: true });
    expect(kalenderStart(verbunden)).toBe("zeiten");
    expect(kalenderStart({ ...verbunden, zeitenOk: true })).toBe("wahl"); // alles erledigt: zum Durchsehen
  });

  it("Google gewählt, aber übersprungen („Versicherer erlaubt das nicht“): Video-Link wird Pflicht", () => {
    const l = lage({ gewaehlt: "google", uebersprungen: true });
    expect(videoNoetig(l)).toBe(true);
    expect(kalenderTeile(l)).toEqual(["wahl", "verbinden", "zeiten", "video"]);
  });

  it("Keinen bzw. iPhone: Einladung per Mail, danach Zeiten, Video-Link und Test-Einladung", () => {
    for (const weg of ["keinen", "anderer"] as const) {
      expect(kalenderTeile(lage({ gewaehlt: weg }))).toEqual(["wahl", "verbinden", "zeiten", "video", "test"]);
    }
    const app = lage({ gewaehlt: "keinen", app: true, zeitenOk: true });
    expect(kalenderStart(app)).toBe("video");
    expect(kalenderStart({ ...app, videoDa: true })).toBe("test");
    expect(kalenderStart({ ...app, videoDa: true, testOk: true })).toBe("wahl");
  });

  it("schon live: keine Test-Einladung nachträglich", () => {
    expect(testNoetig(lage({ app: true, live: true }))).toBe(false);
    expect(kalenderTeile(lage({ app: true, live: true }))).not.toContain("test");
  });

  it("Allianz: Vertreternummer, dann Zeiten, Video-Link, Test-Einladung", () => {
    expect(kalenderTeile(lage({ gewaehlt: "allianz" }))).toEqual(["wahl", "verbinden", "zeiten", "video", "test"]);
    expect(kalenderWeg(lage({ allianz: true }))).toBe("allianz");
  });

  it("Antwort aus dem bisherigen Stand ableiten (Bestandskunden ohne gespeicherte Antwort)", () => {
    expect(kalenderWeg(lage({ microsoft: true }))).toBe("microsoft");
    expect(kalenderWeg(lage({ ics: true }))).toBe("anderer");
    expect(kalenderWeg(lage({ app: true }))).toBe("keinen");
  });

  it("Nachbarn und Zählung", () => {
    const l = lage({ gewaehlt: "keinen" });
    expect(kalenderNachbarn(l, "wahl")).toEqual({ nummer: 1, gesamt: 5, zurueck: null, weiter: "verbinden" });
    expect(kalenderNachbarn(l, "test")).toMatchObject({ nummer: 5, weiter: null, zurueck: "video" });
  });

  it("Antworten additiv aus questionnaire lesen", () => {
    expect(kalenderAntworten({ angabenTeile: ["name"], kalenderWeg: "google", kalenderZeitenOk: true })).toEqual({ weg: "google", zeitenOk: true });
    expect(kalenderAntworten({ kalenderWeg: "quatsch" })).toEqual({ weg: null, zeitenOk: false });
    expect(kalenderAntworten(null)).toEqual({ weg: null, zeitenOk: false });
  });

  it("Allianz-Option nur, wenn möglich; für Allianz-Vertreter zuerst", () => {
    expect(kalenderOptionen({ allianzMoeglich: false, allianzVertreter: false }).map((o) => o.wert)).toEqual(["google", "microsoft", "anderer", "keinen"]);
    expect(kalenderOptionen({ allianzMoeglich: true, allianzVertreter: false }).map((o) => o.wert)).toEqual(["google", "microsoft", "allianz", "anderer", "keinen"]);
    expect(kalenderOptionen({ allianzMoeglich: true, allianzVertreter: true })[0].wert).toBe("allianz");
  });

  it("Texte ohne Gedankenstriche", () => {
    const texte = [
      ...kalenderOptionen({ allianzMoeglich: true, allianzVertreter: true }).flatMap((o) => [o.titel, o.text]),
      ...(["wahl", "verbinden", "zeiten", "video", "test"] as const).flatMap((t) => ["google", "microsoft", "allianz", "keinen"].map((w) => kalenderTitel(t, w as never))),
    ];
    for (const t of texte) expect(t).not.toMatch(strich);
  });
});

describe("Postfach: Signal Iduna und Allianz ausblenden", () => {
  const kunde = (c: Record<string, unknown>, websiteInfo: unknown = null) => ({ websiteInfo, customer: { vermittlerTyp: "vertreter", name: "Agentur Muster", ...c } });

  it("Signal-Iduna-Vertreter an Versicherer, Gesellschaft, Name, Webseite oder Login-Adresse", () => {
    expect(istSignalIdunaVertreter({ vermittlerTyp: "vertreter", versicherer: ["SIGNAL IDUNA Lebensversicherung a. G."] })).toBe(true);
    expect(istSignalIdunaVertreter({ vermittlerTyp: "vertreter", gesellschaften: ["signal-iduna"] })).toBe(true);
    expect(istSignalIdunaVertreter({ vermittlerTyp: "vertreter", kundenName: "Signal Iduna Agentur Berger" })).toBe(true);
    expect(istSignalIdunaVertreter({ vermittlerTyp: "vertreter", webseite: "https://signal-iduna-agentur.de/max.berger/" })).toBe(true);
    expect(istSignalIdunaVertreter({ vermittlerTyp: "vertreter", webseite: "www.signal-iduna.de/max.berger" })).toBe(true);
    expect(istSignalIdunaVertreter({ vermittlerTyp: "vertreter", emails: ["max.berger@signal-iduna.net"] })).toBe(true);
    expect(istSignalIdunaVertreter({ vermittlerTyp: "vertreter", versicherer: ["ERGO"], kundenName: "Agentur Berger" })).toBe(false);
  });

  it("nie für Makler und Mehrfachvertreter", () => {
    expect(istSignalIdunaVertreter({ vermittlerTyp: "makler", versicherer: ["Signal Iduna"] })).toBe(false);
    expect(istSignalIdunaVertreter({ vermittlerTyp: "mehrfachvertreter", versicherer: ["Signal Iduna"] })).toBe(false);
    expect(postfachEntfaellt(kunde({ vermittlerTyp: "makler", name: "Allianz Agentur Lohmann" }))).toBe(false);
  });

  it("Postfach entfällt für Allianz- und Signal-Iduna-Vertreter, sonst nicht", () => {
    expect(postfachEntfaellt(kunde({ name: "Allianz Agentur Lohmann" }))).toBe(true);
    expect(postfachEntfaellt(kunde({ erstinformation: { versicherer: ["Allianz Versicherungs-AG"] } }))).toBe(true);
    expect(postfachEntfaellt(kunde({ agentConfig: { allianzCalendarEnc: "x" } }))).toBe(true);
    expect(postfachEntfaellt(kunde({}, { sourceUrl: "https://vertretung.allianz.de/max.lohmann" }))).toBe(true);
    expect(postfachEntfaellt(kunde({ tarifGesellschaften: ["signal-iduna"] }))).toBe(true);
    expect(postfachEntfaellt(kunde({ users: [{ email: "a.b@signal-iduna.de" }] }))).toBe(true);
    expect(postfachEntfaellt(kunde({ tarifGesellschaften: ["axa"], erstinformation: { versicherer: ["AXA"] } }))).toBe(false);
    expect(postfachEntfaellt(kunde({}))).toBe(false);
  });
});

describe("Postfach: Pfade und Fehler", () => {
  const basis = { teil: null, programm: null, erledigt: false, rueckgabe: null, googleMoeglich: true, microsoftMoeglich: true } as const;

  it("ohne Antwort die Frage, danach genau ein Weg", () => {
    expect(postfachBildschirm(basis)).toBe("wahl");
    expect(postfachBildschirm({ ...basis, programm: "google" })).toBe("verbinden");
    expect(postfachBildschirm({ ...basis, programm: "microsoft" })).toBe("verbinden");
    expect(postfachBildschirm({ ...basis, programm: "anderes" })).toBe("ohne");
  });

  it("Gmail noch nicht freigegeben: ohne Postfach statt Sackgasse", () => {
    expect(programmVerbindbar("google", { googleMoeglich: false, microsoftMoeglich: true })).toBe(false);
    expect(postfachBildschirm({ ...basis, programm: "google", googleMoeglich: false })).toBe("ohne");
  });

  it("Rücksprung aus der Anmeldung und erledigter Schritt zeigen das Ergebnis, die Frage bleibt erreichbar", () => {
    expect(postfachBildschirm({ ...basis, programm: "google", rueckgabe: "denied" })).toBe("fertig");
    expect(postfachBildschirm({ ...basis, erledigt: true })).toBe("fertig");
    expect(postfachBildschirm({ ...basis, erledigt: true, teil: "wahl" })).toBe("wahl");
  });

  it("jeder Fehler heißt ohne Postfach weiter, Erfolg heißt verbunden", () => {
    for (const s of ["denied", "consent", "scope", "error"]) {
      expect(postfachFehler(s)).toBe(true);
      const r = postfachRueckmeldung(s)!;
      expect(r.ok).toBe(false);
      expect(r.text).toContain("ohne Postfach");
      expect(r.text).not.toMatch(strich);
    }
    expect(postfachFehler("connected")).toBe(false);
    expect(postfachRueckmeldung("connected")).toMatchObject({ ok: true });
    expect(postfachRueckmeldung(null)).toBeNull();
  });

  it("Rücksprung in die Einrichtung nur mit Merker „einrichtung“", () => {
    expect(postfachEinrichtungZiel("denied")).toBe("/buyer/einrichtung?schritt=mailbox&teil=fertig&postfach=denied");
    expect(mailBackCookie("einrichtung")).toMatch(/^pg_mail_back=einrichtung;.*HttpOnly/);
    expect(mailBackCookie(null)).toBeNull();
    expect(mailBackCookie("https://boese.example")).toBeNull();
  });

  it("ohne Postfach: nur der Schritt mailbox gilt als erledigt, andere Einträge bleiben", () => {
    const at = new Date("2026-12-19T10:00:00Z");
    expect(mitOhnePostfach({ calendar: { at: "x", reason: "gesellschaft" } }, at)).toEqual({
      calendar: { at: "x", reason: "gesellschaft" },
      mailbox: { at: "2026-12-19T10:00:00.000Z", reason: "ohne_postfach" },
    });
    expect(mitOhnePostfach(null, at)).toEqual({ mailbox: { at: "2026-12-19T10:00:00.000Z", reason: "ohne_postfach" } });
  });

  it("gespeicherte Antwort lesen", () => {
    expect(gespeichertesProgramm({ postfachProgramm: "microsoft" })).toBe("microsoft");
    expect(gespeichertesProgramm({ postfachProgramm: "aol" })).toBeNull();
  });
});
