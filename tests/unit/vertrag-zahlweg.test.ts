// Vertragstext 2.1 Zahlung (Ole, 09.12.2026): vor der Annahme nur „per Karte“, „Später zahlen“ steht im Vertrag.
import { describe, expect, it } from "vitest";
import { spaeterZahlenSatz, zahlwegText } from "@/components/offer-document";

const T = "Die Setupgebühr wird mit Vertragsschluss fällig, per SEPA-Lastschrift oder Karte, automatisch eingezogen.";
const now = new Date("2026-12-09T12:00:00Z");

describe("Vertragstext Zahlung", () => {
  it("offenes Angebot: nur Karte; angenommenes behält den vereinbarten Text", () => {
    expect(zahlwegText(T, { acceptedAt: null })).toBe("Die Setupgebühr wird mit Vertragsschluss fällig, per Karte, automatisch eingezogen.");
    expect(zahlwegText(T, { acceptedAt: new Date("2026-12-01") })).toBe(T);
  });

  it("Später zahlen erlaubt: Satz mit spätestens 14 Tagen vor Start, ohne Gedankenstriche", () => {
    const s = spaeterZahlenSatz({ allowPayLater: true, acceptedAt: null, startDate: new Date("2027-02-15T12:00:00Z") }, now);
    expect(s).toBe(" Auf Wunsch wählen Sie bei der Annahme einen späteren Zahlungstag, spätestens 14 Tage vor dem Start der Kampagne.");
    expect(s).not.toMatch(/[–—]/);
  });

  it("kein Satz: nicht erlaubt, angenommen, Test oder Start zu nah", () => {
    const start = new Date("2027-02-15T12:00:00Z");
    expect(spaeterZahlenSatz({ allowPayLater: false, acceptedAt: null, startDate: start }, now)).toBe("");
    expect(spaeterZahlenSatz({ allowPayLater: true, acceptedAt: now, startDate: start }, now)).toBe("");
    expect(spaeterZahlenSatz({ allowPayLater: true, isTest: true, acceptedAt: null, startDate: start }, now)).toBe("");
    expect(spaeterZahlenSatz({ allowPayLater: true, acceptedAt: null, startDate: new Date("2026-12-15T12:00:00Z") }, now)).toBe("");
  });
});

import { baueAngebotsMail, offerMailVorauszahlungSpaeter, OFFER_MAIL_VORAUSZAHLUNG } from "@/lib/email";

describe("Angebotsmail Vorauszahlung", () => {
  const basis = { greeting: "Hallo Sascha,", number: "PG-1", validUntil: new Date("2026-12-19"), offerUrl: "https://x.test/a", vorauszahlung: true };
  it("später zahlen erlaubt: nicht „mit Annahme fällig“, Du und Sie", () => {
    const m = baueAngebotsMail({ ...basis, du: true, vorauszahlungSpaeter: true } as never);
    expect(m.text).toContain(offerMailVorauszahlungSpaeter(true));
    expect(m.text).not.toContain("mit Annahme fällig");
    expect(offerMailVorauszahlungSpaeter(false)).toBe("Zahlung im Voraus: Sie zahlen jetzt oder an einem späteren Tag Ihrer Wahl, spätestens 14 Tage vor dem Start. Die Laufzeit beginnt mit dem Start der Kampagne.");
    expect(offerMailVorauszahlungSpaeter(true)).not.toMatch(/[–—]/);
  });
  it("ohne später zahlen: wie bisher mit Annahme fällig", () => {
    const m = baueAngebotsMail({ ...basis } as never);
    expect(m.text).toContain(OFFER_MAIL_VORAUSZAHLUNG);
  });
});
