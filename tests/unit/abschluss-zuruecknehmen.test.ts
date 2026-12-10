// Abschluss zurücknehmen (Ole, 10.12.2026): Status vor dem Abschluss aus dem Verlauf.
import { describe, expect, it } from "vitest";
import { statusVorAbschluss } from "@/lib/abschluss-zuruecknehmen";

describe("statusVorAbschluss", () => {
  it("letzter aktiver Status vor dem letzten Abschluss", () => {
    expect(
      statusVorAbschluss([
        { kind: "status", text: "Status: Nicht erreicht" },
        { kind: "status", text: "Status: In Beratung" },
        { kind: "notiz", text: "Rückruf morgen" },
        { kind: "abschluss", text: "Abschluss: 30 € im Monat" },
      ]),
    ).toBe("In Beratung");
  });
  it("Status nach dem Abschluss zählt nicht, Grund in Klammern wird abgeschnitten", () => {
    expect(
      statusVorAbschluss([
        { kind: "status", text: "Status: Angebot gesendet" },
        { kind: "abschluss", text: "Abschluss" },
        { kind: "status", text: "Status: Im Gespräch" },
      ]),
    ).toBe("Angebot gesendet");
  });
  it("ohne Verlauf, nur Neuer Lead oder verloren: In Beratung", () => {
    expect(statusVorAbschluss([])).toBe("In Beratung");
    expect(statusVorAbschluss([{ kind: "status", text: "Status: Neuer Lead" }, { kind: "abschluss", text: "x" }])).toBe("In Beratung");
    expect(statusVorAbschluss([{ kind: "status", text: "Status: Disqualifiziert (Falsche Daten)" }, { kind: "abschluss", text: "x" }])).toBe("In Beratung");
  });
});
