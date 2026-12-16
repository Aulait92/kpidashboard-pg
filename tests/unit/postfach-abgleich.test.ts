import { describe, expect, it } from "vitest";
import { eigenerMailText, empfaengerVon, schonImVerlauf } from "@/lib/vertrieb/postfach-abgleich";
import { lesenErlaubt, CRM_MICROSOFT_SCOPE } from "@/lib/vertrieb/crm-postfach";

describe("Gesendete Mails aus dem Postfach in den Verlauf (Ole, 16.12.2026)", () => {
  it("Empfänger aus An, Cc und Bcc, klein und ohne Dubletten", () => {
    expect(empfaengerVon({ id: "1", toRecipients: [{ emailAddress: { address: "Max@Firma.de" } }], ccRecipients: [{ emailAddress: { address: "max@firma.de" } }], bccRecipients: [{ emailAddress: { address: "b@x.de" } }] })).toEqual(["max@firma.de", "b@x.de"]);
  });

  it("nur der eigene Text, ohne zitierte Mail", () => {
    expect(eigenerMailText("Hallo Herr Luh,\n\nanbei die Auskunft.\n\nVon: Philipp Luh <p@x.de>\nGesendet: Montag\n\nalter Text")).toBe("Hallo Herr Luh,\n\nanbei die Auskunft.");
    expect(eigenerMailText("Danke!\n\n-----Original Message-----\nalt")).toBe("Danke!");
    expect(eigenerMailText("Gerne.\n\nAm 02.12.2026 um 10:00 schrieb Max Muster <m@x.de>:\n> alt")).toBe("Gerne.");
  });

  it("aus der App gesendete Mail steht schon im Verlauf: kein zweiter Eintrag", () => {
    const t = new Date("2026-12-16T10:00:00Z");
    const a = [{ type: "EMAIL", occurredAt: new Date("2026-12-16T10:02:00Z"), note: "Ihr Angebot\n\nHallo …" }];
    expect(schonImVerlauf(a, t, "Ihr Angebot")).toBe(true);
    expect(schonImVerlauf(a, t, "Etwas anderes")).toBe(false);
    expect(schonImVerlauf(a, new Date("2026-12-16T11:00:00Z"), "Ihr Angebot")).toBe(false);
  });

  it("Leserecht: Mail.Read im Scope, auch mit Graph-Präfix", () => {
    expect(lesenErlaubt(CRM_MICROSOFT_SCOPE)).toBe(true);
    expect(lesenErlaubt("https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/Mail.Send")).toBe(true);
    expect(lesenErlaubt("offline_access User.Read Mail.Send")).toBe(false);
    expect(lesenErlaubt(null)).toBe(false);
  });
});
