// Angebotsmail bearbeiten (Ole, 03.12.2026): Betreff, Anrede, Einleitung und persönlicher Absatz ersetzen den Standard.
import { describe, expect, it } from "vitest";
import { angebotsMailStandard, baueAngebotsMail } from "@/lib/email";

const basis = { greeting: "Guten Tag Stefan Barg,", number: "PG-2026-0174", offerUrl: "https://app.example/angebot/x", validUntil: new Date("2026-12-17T12:00:00Z") };

describe("Angebotsmail mit eigenen Texten", () => {
  it("ohne eigene Texte bleibt der Standard", () => {
    const m = baueAngebotsMail(basis);
    expect(m.subject).toBe("Ihr Angebot von performancegrowth (PG-2026-0174)");
    expect(m.html).toContain("vielen Dank für das Gespräch");
    expect(angebotsMailStandard(basis)).toEqual({ betreff: m.subject, anrede: basis.greeting, einleitung: expect.stringContaining("vielen Dank") });
  });
  it("eigene Felder ersetzen Betreff, Anrede, Einleitung und ergänzen den Absatz", () => {
    const m = baueAngebotsMail({ ...basis, eigen: { betreff: "Unser Angebot für Sie", anrede: "Hallo Herr Barg,", einleitung: "wie am Telefon besprochen.\nHier der Link.", zusatz: "Start am 07.12. <b>wie vereinbart</b>." } });
    expect(m.subject).toBe("Unser Angebot für Sie");
    expect(m.html).toContain("Hallo Herr Barg,");
    expect(m.html).toContain("wie am Telefon besprochen.<br>Hier der Link.");
    expect(m.html).not.toContain("vielen Dank für das Gespräch");
    expect(m.html).toContain("&lt;b&gt;wie vereinbart&lt;/b&gt;");
    expect(m.text).toContain("Start am 07.12.");
    expect(m.text).toContain(basis.offerUrl);
  });
  it("leere Felder fallen auf den Standard zurück", () => {
    const m = baueAngebotsMail({ ...basis, eigen: { betreff: "  ", einleitung: "" } });
    expect(m.subject).toContain("PG-2026-0174");
    expect(m.html).toContain("vielen Dank für das Gespräch");
  });
});
