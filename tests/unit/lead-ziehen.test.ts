// Leads selbst übernehmen (Ole, 01.12.2026, lib/lead-ziehen.ts): Entscheidung und Texte.
import { describe, expect, it } from "vitest";
import * as z from "@/lib/lead-ziehen";

const inhaber = new Set(["owner"]);
const lage = (zustaendig: string | null, einstellung = z.ZIEH_STANDARD) => z.ziehLage({ einstellung, zustaendig, ich: "anna", inhaber });

describe("ziehLage", () => {
  it("frei: niemand zuständig oder beim Inhaber", () => {
    expect(lage(null)).toBe("frei");
    expect(lage("owner")).toBe("frei");
  });
  it("eigener Lead bleibt eigen, auch wenn ausgeschaltet", () => {
    expect(lage("anna")).toBe("eigen");
    expect(lage("anna", { an: false, fremd: "bestaetigen" })).toBe("eigen");
  });
  it("fremder Lead: Rückfrage oder gesperrt je Einstellung", () => {
    expect(lage("ben")).toBe("fremd");
    expect(lage("ben", { an: true, fremd: "aus" })).toBe("gesperrt");
    expect(lage(null, { an: true, fremd: "aus" })).toBe("frei");
  });
  it("ausgeschaltet: nichts zu ziehen", () => {
    expect(lage(null, { an: false, fremd: "bestaetigen" })).toBe("aus");
    expect(lage("ben", { an: false, fremd: "bestaetigen" })).toBe("aus");
  });
  it("Standard: an, fremde nach Rückfrage; unbekannte Werte fallen auf Rückfrage", () => {
    expect(z.ZIEH_STANDARD).toEqual({ an: true, fremd: "bestaetigen" });
    expect(z.fremdModus("aus")).toBe("aus");
    expect(z.fremdModus("irgendwas")).toBe("bestaetigen");
    expect(z.fremdModus(null)).toBe("bestaetigen");
  });
});

describe("Texte", () => {
  it("Hinweis, Rückfrage und Verlauf mit Namen", () => {
    expect(z.gehoertText("Ben")).toBe("Gehört gerade Ben");
    expect(z.fremdFrage("Ben")).toContain("Ben sieht ihn danach nicht mehr");
    expect(z.verlaufText("Anna", null)).toBe("Anna hat den Lead übernommen.");
    expect(z.verlaufText("Anna", "Ben")).toBe("Anna hat den Lead von Ben übernommen.");
    expect(z.kostenHinweisSelbst("49 € netto")).toContain("49 € netto im Monat");
  });
  it("ohne Gedankenstriche", () => {
    const texte = [
      z.gehoertText("X"),
      z.fremdFrage("X"),
      z.verlaufText("X", "Y"),
      z.pushAnVorherigen("X", "Y").title,
      z.pushAnVorherigen("X", "Y").body,
      z.kostenHinweisSelbst("1 €"),
      z.AUS_FEHLER,
      z.GESPERRT_FEHLER,
      z.WEG_FEHLER,
      z.EINSTELLUNG_TITEL,
      z.EINSTELLUNG_TEXT,
      z.FREMD_LABEL,
      ...z.FREMD_OPTIONEN.map((o) => o.label),
    ];
    for (const t of texte) expect(t).not.toMatch(/[–—]/);
  });
});
