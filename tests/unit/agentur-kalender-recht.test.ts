import { describe, expect, it } from "vitest";
import { darfAgenturKalenderWechseln, darfAgenturZeitenBearbeiten, verbundenUeber, verbundenVon } from "@/lib/calendar/agentur-kalender-recht";

// Agentur-Kalender trennen/wechseln (Ole, 30.11.2026): Inhaber immer, Berater nur, wenn er über sein Konto läuft.
describe("darfAgenturKalenderWechseln", () => {
  const lisa = { teamRole: "advisor" as const, userId: "u_lisa", email: "Lisa@Firma.de" };
  const max = { teamRole: "advisor" as const, userId: "u_max", email: "max@firma.de" };
  const inhaber = { teamRole: "owner" as const, userId: "u_ich", email: "chef@firma.de" };

  it("Inhaber darf immer, auch ohne Verbindung", () => {
    expect(darfAgenturKalenderWechseln(inhaber, null)).toBe(true);
    expect(darfAgenturKalenderWechseln(inhaber, { provider: "google", accountEmail: "lisa@firma.de" })).toBe(true);
  });

  it("Berater darf den von ihm verbundenen Kalender (connectedByUserId)", () => {
    const conn = { provider: "google", accountEmail: "andere@gmail.com", connectedByUserId: "u_lisa" };
    expect(darfAgenturKalenderWechseln(lisa, conn)).toBe(true);
    expect(darfAgenturKalenderWechseln(max, conn)).toBe(false);
  });

  it("Bestand ohne connectedByUserId: Konto-Adresse des Kalenders = Login-Adresse (Groß/klein egal)", () => {
    const conn = { provider: "google", accountEmail: "lisa@firma.de ", connectedByUserId: null };
    expect(darfAgenturKalenderWechseln(lisa, conn)).toBe(true);
    expect(darfAgenturKalenderWechseln(max, conn)).toBe(false);
  });

  it("connectedByUserId geht vor der Adresse (später ein anderer verbunden)", () => {
    expect(darfAgenturKalenderWechseln(lisa, { provider: "microsoft", accountEmail: "lisa@firma.de", connectedByUserId: "u_ich" })).toBe(false);
  });

  it("fremder Kalender, getrennt ohne Merker, App-Kalender und Vorschau: nein", () => {
    expect(darfAgenturKalenderWechseln(lisa, { provider: "google", accountEmail: "chef@firma.de" })).toBe(false);
    expect(darfAgenturKalenderWechseln(lisa, { provider: "google", accountEmail: null, connectedByUserId: null })).toBe(false);
    expect(darfAgenturKalenderWechseln(lisa, null)).toBe(false);
    expect(darfAgenturKalenderWechseln(lisa, { provider: "app", accountEmail: "lisa@firma.de" })).toBe(false);
    expect(darfAgenturKalenderWechseln({ ...lisa, preview: true }, { provider: "google", connectedByUserId: "u_lisa" })).toBe(false);
    expect(darfAgenturKalenderWechseln({ ...inhaber, preview: true }, null)).toBe(false);
    expect(verbundenUeber({ userId: null, email: "lisa@firma.de" }, { accountEmail: "lisa@firma.de" })).toBe(false);
  });

  it("verbundenVon für die Diagnose: ohne Adressen", () => {
    const team = [
      { id: "u_ich", email: "chef@firma.de", displayName: "Karsten", teamRole: "owner" },
      { id: "u_lisa", email: "lisa@firma.de", displayName: "Lisa Leinweber", teamRole: "advisor" },
    ];
    expect(verbundenVon({ accountEmail: "LISA@firma.de" }, team)).toBe("berater:Lisa Leinweber");
    expect(verbundenVon({ accountEmail: "chef@firma.de" }, team)).toBe("inhaber");
    expect(verbundenVon({ accountEmail: "info@gmail.com" }, team)).toBe("unbekannt");
    expect(verbundenVon(null, team)).toBe("unbekannt");
  });

  it("Zeiten pflegen: wie Wechseln, aber auch beim App-Kalender (nach dem Kalender-Link)", () => {
    expect(darfAgenturZeitenBearbeiten(lisa, { provider: "app", accountEmail: null, connectedByUserId: "u_lisa" })).toBe(true);
    expect(darfAgenturZeitenBearbeiten(max, { provider: "app", accountEmail: null, connectedByUserId: "u_lisa" })).toBe(false);
    expect(darfAgenturZeitenBearbeiten(lisa, { provider: "google", accountEmail: "chef@firma.de" })).toBe(false);
    expect(darfAgenturZeitenBearbeiten(inhaber, null)).toBe(true);
    expect(darfAgenturZeitenBearbeiten({ ...lisa, preview: true }, { provider: "google", connectedByUserId: "u_lisa" })).toBe(false);
  });
});
