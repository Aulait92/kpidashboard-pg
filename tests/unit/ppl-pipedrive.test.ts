import { afterEach, describe, expect, it, vi } from "vitest";
import { dealTitel, ermittleZiel, normName, notizHtml, produktKurz } from "@/lib/ppl/pipedrive";
import { formularEinwilligung, kanaeleAusText, poolFelder } from "@/lib/ppl/meta-formular";
import { hatGedankenstrich } from "@/lib/gedankenstriche";

const PFOTENSCHUTZ =
  "Ich willige ein, dass ein spezialisierter Katzenversicherungs-Experte mich kontaktieren und mir meine persönlichen Angebote zeigen darf. Dafür dürfen meine Angaben an den Berater weitergegeben werden. (Jederzeit widerrufbar.)";

describe("Pipedrive: Inhalt", () => {
  it("Deal-Titel nach Marcos Schema, ohne Gedankenstrich", () => {
    const t = dealTitel({ product: "Katzenkrankenversicherung", name: "Anna Muster", phone: "4915112345678", email: "anna@example.com" });
    expect(t).toMatch(/^TKV Katze - Anna Muster - .+ - anna@example\.com$/);
    expect(hatGedankenstrich(t)).toBe(false);
    expect(dealTitel({ product: "Katzenkrankenversicherung", name: "Anna Muster", phone: null, email: null })).toBe("TKV Katze - Anna Muster");
    expect(produktKurz("Hundekrankenversicherung")).toBe("TKV Hund");
  });
  it("Notiz mit Tierdaten, Alter, Einwilligung und Lead-ID, HTML maskiert", () => {
    const html = notizHtml(
      {
        id: "lead1",
        answers: [
          { label: "Tiername", value: "Minka <3" },
          { label: "Geburtsmonat (Tier)", value: "Mai" },
          { label: "Geburtsjahr (Tier)", value: "2023" },
          { label: "Telefon", value: "0151" },
        ],
        consent: { text: PFOTENSCHUTZ, at: "2026-12-01T09:00:00Z" },
        deliveredAt: new Date("2026-12-01T10:00:00Z"),
      },
      new Date("2026-12-01T10:00:00Z"),
    );
    expect(html).toContain("Tiername: Minka &lt;3");
    expect(html).toContain("Alter (berechnet): 3 Jahre");
    expect(html).toContain("Lead-ID: lead1");
    expect(html).toContain("Katzenversicherungs-Experte");
    expect(html).not.toContain("Telefon: 0151");
  });
  it("Pipeline-Name mit Gedankenstrich passt auf den Präfix", () => {
    expect(normName("Tierleads – Allianz")).toBe("tierleads - allianz");
    expect(normName("Tierleads – Allianz").startsWith(normName("Tierleads - Alli"))).toBe(true);
  });
});

describe("Pipedrive: Pipeline und Stufen per API", () => {
  afterEach(() => vi.unstubAllGlobals());
  const antwort = (data: unknown) => new Response(JSON.stringify({ success: true, data }), { status: 200, headers: { "content-type": "application/json" } });
  const cfg = { pipelinePrefix: "Tierleads - Alli", stageNeuName: "Neuer Tierlead", stageReklamationName: "Reklamation" };

  it("findet Pipeline und Stufen, Token nur als Parameter", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (u: URL) => {
      urls.push(String(u));
      if (u.pathname.endsWith("/pipelines")) return antwort([{ id: 1, name: "Sales" }, { id: 7, name: "Tierleads – Allianz Rutsch" }]);
      return antwort([{ id: 70, name: "Neuer Tierlead", pipeline_id: 7 }, { id: 71, name: "Reklamation", pipeline_id: 7 }, { id: 10, name: "Neuer Tierlead", pipeline_id: 1 }]);
    });
    await expect(ermittleZiel("tok", cfg)).resolves.toEqual({ pipelineId: 7, pipelineName: "Tierleads – Allianz Rutsch", stageNeuId: 70, stageReklamationId: 71 });
    expect(urls[1]).toContain("pipeline_id=7");
  });
  it("klare Fehler, nichts geraten", async () => {
    vi.stubGlobal("fetch", async () => antwort([{ id: 1, name: "Sales" }]));
    await expect(ermittleZiel("tok", cfg)).rejects.toThrow(/nicht gefunden/);
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ success: false, error: "unauthorized" }), { status: 401 }));
    await expect(ermittleZiel("tok", cfg)).rejects.toThrow(/Token ungültig/);
  });
});

describe("Meta-Formular als PPL-Quelle", () => {
  it("Kanäle nur, wenn der Text sie nennt (Pfotenschutz: keiner)", () => {
    expect(kanaeleAusText(PFOTENSCHUTZ)).toEqual([]);
    expect(kanaeleAusText("per Telefon, E-Mail oder WhatsApp")).toEqual(["Telefon", "E-Mail", "WhatsApp"]);
  });
  it("Nachweis aus Knopf-Fassung bzw. Häkchen, fehlendes Häkchen sperrt", () => {
    const src = { consentVersion: "knopf-2026-11", consentText: PFOTENSCHUTZ };
    const ja = formularEinwilligung({ disclaimer: [{ key: "x", checked: true, text: "" }] as never, createdAt: "2026-12-01T09:00:00Z", formId: "123" }, src, new Date("2026-12-01T10:00:00Z"));
    expect(ja).toMatchObject({ text: PFOTENSCHUTZ, kanaele: [], funnel: "meta:123" });
    expect(formularEinwilligung({ disclaimer: [{ key: "x", checked: false, text: "" }] as never, createdAt: "2026-12-01T09:00:00Z", formId: "123" }, src)).toBe("fehlt");
    expect(formularEinwilligung({ disclaimer: null, createdAt: "2026-12-01T09:00:00Z", formId: "123" }, { consentVersion: null, consentText: null })).toBeNull();
  });
  it("Feldnamen lesbar, Kontaktfelder bleiben", () => {
    expect(poolFelder({ full_name: "Anna", phone_number: "+49151", "wie_alt_ist_ihre_katze?": "3_jahre" }, { "wie_alt_ist_ihre_katze?": "Wie alt ist Ihre Katze?" })).toEqual({
      full_name: "Anna",
      phone_number: "+49151",
      "Wie alt ist Ihre Katze?": "3 jahre",
    });
  });
});
