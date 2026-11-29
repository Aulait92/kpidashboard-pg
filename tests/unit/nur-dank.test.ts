// Nur ein Dank bzw. eine kurze Bestätigung (Fall Zosel, Ole 29.11.2026): keine Antwort nötig, nie eine Wiederholung.
import { describe, expect, it } from "vitest";
import { istNurDank } from "@/lib/whatsapp/gespraech";

describe("istNurDank", () => {
  it("Dank, ok, Emoji", () => {
    for (const t of ["Danke", "Danke!", "danke.", "ok danke", "Ok, danke!", "Vielen Dank", "Dankeschön 😊", "👍", "🙏🙏", "Alles klar, danke", "Danke nochmal", "Super danke", "okay"]) expect(istNurDank(t), t).toBe(true);
  });
  it("mit Inhalt bzw. Frage nicht", () => {
    for (const t of ["", "Danke, aber ich habe noch eine Frage", "Danke, wann ist der Termin?", "Ich kenne mich aber nicht so aus. (Technik).Anruf über Whats App. Immo über Allianz versichert", "Nein danke", "Ja", "ok?", "Weiß ich nicht"]) expect(istNurDank(t), t).toBe(false);
  });
});
