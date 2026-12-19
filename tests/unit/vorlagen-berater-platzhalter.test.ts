// Berater als Meta-Platzhalter (Ole, 08.12.2026, „ja bau das“; Vorbild Maklervollmacht v6): Die Person in den Vorlagen
// ist ab der neuen Textversion je Zweck ein Platzhalter (zuständiger Berater je Nachricht) statt beim Einreichen fest
// eingesetzt (Inhaber). Ältere freigegebene Fassungen behalten genau ihre Parameter.
import { describe, expect, it } from "vitest";
import {
  absenderBelegung,
  BERATER_PLATZHALTER_AB,
  beraterWerte,
  formsFor,
  mitBeraterPlatzhaltern,
  neuePlatzhalter,
  noticeBody,
  paramLabelsFor,
  PLATZHALTER_AB,
  rankTemplates,
  REST_PARAMS,
  TEMPLATE_BODY,
  TEMPLATE_BODY_B,
  templateVersionFor,
  variantsFor,
  vorlagenRest,
  type NoticePurpose,
} from "@/lib/whatsapp/templates";
import {
  buildTemplateRequest,
  categoryFor,
  exampleRestFor,
  metaTemplateProblems,
  plannedTemplates,
  purposesFor,
  templateNamesOf,
} from "@/lib/whatsapp/template-plan";

// Zweck: [bisherige Version, neue Version, Werte nach dem Namen bisher, neu (Fassung a; b in Klammern, falls anders)]
const ERWARTET: Record<string, [number, number, number, number, number?]> = {
  booking_confirmation: [6, 7, 3, 5],
  booking_prep_nudge: [2, 3, 1, 2],
  // Terminstrecke (Ole, 19.12.2026): neu, von Anfang an mit dem Berater als Platzhalter
  termin_nicht_erreicht: [0, 1, 0, 1],
  // Ole, 20.12.2026 (lib/termin-zusage.ts): neu, von Anfang an mit dem Berater als Platzhalter
  reminder_angebot: [0, 1, 2, 3],
  reminder_soon_angebot: [0, 1, 2, 3],
  termin_morgen: [0, 1, 1, 2],
  reschedule: [5, 6, 3, 4],
  followup: [5, 6, 2, 3],
  followup_offer_selbst: [5, 6, 1, 2],
  offer_bedenkzeit: [6, 7, 1, 2],
  followup_noshow: [5, 6, 0, 1],
  followup_absage: [1, 2, 0, 1],
  followup_last: [5, 6, 0, 0, 1],
  campaign_cross_sell: [4, 5, 1, 2],
  campaign_review: [4, 5, 0, 1],
  campaign_birthday: [4, 5, 0, 1],
  campaign_renewal: [4, 5, 1, 2],
  review_request: [3, 4, 1, 2],
  referral_request: [4, 5, 2, 3],
  referral_thanks: [3, 4, 0, 1],
  referral_update: [3, 4, 1, 2],
};
const KATEGORIE_UTILITY = ["booking_confirmation", "booking_prep_nudge", "reschedule", "termin_nicht_erreicht", "reminder_angebot", "reminder_soon_angebot", "termin_morgen"];
// Seit der Terminstrecke (Ole, 19.12.2026) mit neuem Text und anderer Belegung: eigene Prüfung in termin-strecke-neu.test.ts
const SPAETER_GEAENDERT = ["booking_confirmation", "booking_prep_nudge"];

// Kundenfall CL Capital Living: Inhaber Karsten Grzella (so wurde bisher eingereicht)
const inhaber = templateNamesOf("CL Capital Living GmbH", ", Ihr Versicherungsmakler", "Karsten Grzella", "Herr");
const zweck = Object.keys(BERATER_PLATZHALTER_AB) as NoticePurpose[];

describe("Berater als Meta-Platzhalter", () => {
  it("alle Zwecke mit Person sind erfasst, Erstanschreiben und [Firma]-Texte nicht", () => {
    expect(zweck.sort()).toEqual(Object.keys(ERWARTET).sort());
    // Jeder Text mit einer Person-Marke (a oder b) steht in der Liste (Maklervollmacht hat sie seit v6 schon als Platzhalter)
    const mitPerson = (Object.keys(TEMPLATE_BODY) as NoticePurpose[]).filter((p) =>
      [TEMPLATE_BODY[p], TEMPLATE_BODY_B[p]].some((b) => b && /\[(Berater|BeraterNom|BeraterDat|Kurzname)\]/.test(`${b.sie} ${b.du ?? ""}`)),
    );
    expect(mitPerson.sort()).toEqual(zweck.sort());
  });

  it("je Zweck neue Version, Kategorie wie bisher, Parameterzahl alt gegen neu", () => {
    for (const p of zweck.filter((x) => !SPAETER_GEAENDERT.includes(x))) {
      const [alt, neu, restAlt, restNeu, restNeuB] = ERWARTET[p];
      expect(templateVersionFor(p), p).toBe(`v${neu}`);
      expect(BERATER_PLATZHALTER_AB[p], p).toBe(neu);
      expect(categoryFor(p), p).toBe(KATEGORIE_UTILITY.includes(p) ? "UTILITY" : "MARKETING");
      // ältere freigegebene Fassungen: genau die Werte des Absenders (REST_PARAMS), keine Person
      expect(PLATZHALTER_AB[p], p).toEqual({
        version: neu,
        frueher: REST_PARAMS[p],
      });
      expect(REST_PARAMS[p].length, p).toBe(restAlt);
      expect(neuePlatzhalter(p, alt), p).toBe(false);
      expect(neuePlatzhalter(p, neu), p).toBe(true);
      expect(exampleRestFor(p, "sie", alt), p).toHaveLength(restAlt);
      expect(exampleRestFor(p, "sie", neu), p).toHaveLength(restNeu);
      expect(paramLabelsFor(p, "sie_ohne_name"), p).toHaveLength(restNeu);
      expect(paramLabelsFor(p, "sie_ohne_name", "b"), p).toHaveLength(variantsFor(p).includes("b") ? (restNeuB ?? restNeu) : restNeu);
    }
  });

  it("eingereichte Texte: Person als Platzhalter, kein Inhabername, Meta-Regeln (Ende, Nachbarn, Dichte), keine Gedankenstriche", () => {
    for (const p of zweck)
      for (const variant of variantsFor(p))
        for (const form of formsFor(p)) {
          const req = buildTemplateRequest(p, inhaber, undefined, form, {
            variant,
          });
          const body = (
            req.components as {
              type: string;
              text?: string;
              example?: { body_text: string[][] };
            }[]
          ).find((c) => c.type === "BODY")!;
          const text = body.text!;
          const bsp = body.example?.body_text[0] ?? [];
          expect(req.name, req.name).toMatch(new RegExp(`^pg_${p}_${templateVersionFor(p)}(_b)?(_sie(_ohne_name)?)?$`));
          expect(metaTemplateProblems(text, bsp), `${req.name}: ${text}`).toEqual([]);
          expect(text, req.name).not.toMatch(/Grzella|Karsten|\[Berater|\[Kurzname\]/);
          expect(text, req.name).not.toMatch(/[–—]/);
          expect(text, req.name).not.toMatch(/\{\{\d+\}\}[\s.!?,:;)]*$/);
          expect(text, req.name).not.toMatch(/\{\{\d+\}\}\s*\{\{\d+\}\}/);
          // Beispielwerte für die Prüfung durch Meta: Person „Herr Schmidt“/„Herrn Schmidt“ bzw. „Thomas“ (Du), voller Name
          expect(
            bsp.some((e) => /^(Herrn? Schmidt|Thomas|Thomas Schmidt)$/.test(e)) ||
              !/\[Berater/.test(`${(variant === "b" ? TEMPLATE_BODY_B[p] : TEMPLATE_BODY[p])!.sie}`),
            req.name,
          ).toBe(true);
          if (form === "du") expect(bsp, req.name).not.toContain("Herrn Schmidt");
        }
  });

  it("Du- und Sie-Text haben Platzhalter und Personen in derselben Reihenfolge", () => {
    const folge = (t: string) => [...t.matchAll(/\{\{\d+\}\}|\[(?:BeraterNom|BeraterDat|Berater)\]/g)].map((m) => m[0]);
    for (const p of zweck) for (const b of [TEMPLATE_BODY[p], TEMPLATE_BODY_B[p]]) if (b?.du) expect(folge(b.du), p).toEqual(folge(b.sie));
  });

  it("mitBeraterPlatzhaltern nummeriert fortlaufend in Textreihenfolge", () => {
    expect(mitBeraterPlatzhaltern("Guten Tag {{1}}, Termin bei [BeraterDat]: {{2}} ({{3}}). {{4}} kann [BeraterNom] Ihr Angebot")).toBe(
      "Guten Tag {{1}}, Termin bei {{2}}: {{3}} ({{4}}). {{5}} kann {{6}} Ihr Angebot",
    );
    expect(mitBeraterPlatzhaltern("Guten Tag, hier ist [Berater], Ihr Makler. Thema {{1}}?")).toBe("Guten Tag, hier ist {{1}}, Ihr Makler. Thema {{2}}?");
  });

  it("vorlagenRest: Person nur bei der neuen Fassung, ältere und von Hand angelegte unverändert", () => {
    const w = {
      nom: "Frau Leinweber",
      dat: "Frau Leinweber",
      voll: "Lisa Leinweber",
    };
    const rest = ["Mo., 14.12., 10:00 Uhr", "Telefon", "Wir rufen Sie an."];
    expect(vorlagenRest("booking_confirmation", "pg_booking_confirmation_v7_sie", rest, w)).toEqual(["Frau Leinweber", ...rest, "Frau Leinweber"]);
    expect(vorlagenRest("booking_confirmation", "pg_booking_confirmation_v7_ki_sie_ohne_name_r2", rest, w)).toEqual([
      "Frau Leinweber",
      ...rest,
      "Frau Leinweber",
    ]);
    expect(vorlagenRest("booking_confirmation", "pg_booking_confirmation_v6_sie", rest, w)).toEqual(rest);
    expect(vorlagenRest("booking_confirmation", "eigene_bestaetigung", rest, w)).toEqual(rest);
    expect(
      vorlagenRest("followup", "pg_followup_v6", ["Di 10 Uhr", "Mi 16 Uhr"], {
        nom: "Lisa",
        dat: "Lisa",
        voll: "Lisa Leinweber",
      }),
    ).toEqual(["Lisa", "Di 10 Uhr", "Mi 16 Uhr"]);
    // Angebot selbst gesendet: {{2}} (Nominativ) liefert der Absender schon, neu davor der Dativ
    expect(vorlagenRest("followup_offer_selbst", "pg_followup_offer_selbst_v6_sie", ["Frau Leinweber"], w)).toEqual(["Frau Leinweber", "Frau Leinweber"]);
    // Letzte Nachricht: nur Fassung b nennt die Person
    expect(vorlagenRest("followup_last", "pg_followup_last_v6_sie", [], w)).toEqual([]);
    expect(vorlagenRest("followup_last", "pg_followup_last_v6_b_sie", [], w)).toEqual(["Frau Leinweber"]);
    expect(vorlagenRest("referral_update", "pg_referral_update_v4_sie", ["Stand"], w)).toEqual(["Lisa Leinweber", "Stand"]);
    expect(vorlagenRest("maklervollmacht", "pg_maklervollmacht_v6_sie", ["x", "y"], w)).toEqual(["x", "y"]);
  });

  it("Person je Lead wie im Freitext: Berater ≠ Inhaber (Sie voller Name ohne Anrede, Du Vorname), sonst Inhaber", () => {
    const beiLisa = {
      firm: "CL Capital Living GmbH",
      advisor: "Lisa Leinweber",
      kurz: "Lisa",
      vermittler: { name: "Lisa Leinweber", anrede: null },
    };
    expect(beraterWerte(beiLisa, "sie")).toEqual({
      nom: "Lisa Leinweber",
      dat: "Lisa Leinweber",
      voll: "Lisa Leinweber",
    });
    expect(beraterWerte(beiLisa, "du")).toEqual({
      nom: "Lisa",
      dat: "Lisa",
      voll: "Lisa Leinweber",
    });
    expect(beraterWerte(inhaber, "sie")).toMatchObject({
      nom: "Herr Grzella",
      dat: "Herrn Grzella",
    });
    expect(beraterWerte(inhaber, "du")).toMatchObject({
      nom: "Karsten",
      dat: "Karsten",
    });
    // Freitext unverändert: die Person aus den Namen im Text
    expect(noticeBody("followup", "sie", beiLisa, ["Di 10 Uhr", "Mi 16 Uhr"])).toContain(
      "Gespräch mit Lisa Leinweber hätte ich zwei Zeiten frei: Di 10 Uhr oder Mi 16 Uhr.",
    );
    expect(noticeBody("booking_confirmation", "sie", inhaber, ["Mo 10 Uhr", "30"])).toBe("Herr Grzella hält sich Mo 10 Uhr, 30 Minuten nur für Sie frei. Können Sie den Termin sicher wahrnehmen?");
  });

  it("bis zur Freigabe: die Fassung direkt davor bekommt die normalen Werte (nicht legacyParams), ältere nicht", () => {
    expect(absenderBelegung("followup", "pg_followup_v6_sie", true)).toBe(true);
    expect(absenderBelegung("followup", "pg_followup_v5_sie", false)).toBe(true);
    expect(absenderBelegung("followup", "pg_followup_v4_sie", false)).toBe(false);
    expect(absenderBelegung("reminder", "pg_reminder_v4_sie", false)).toBe(false);
  });

  it("Bewertungsbitte: v3 darf bis zur Freigabe von v4 weiter raus, v2 nie", () => {
    const k = { firstName: "Julia", lastName: "Schneider", salutation: "Frau" };
    const v2 = {
      name: "pg_review_request_v2_sie",
      body: "Guten Tag {{1}}, alt {{2}} Grüße",
    };
    const v3 = {
      name: "pg_review_request_v3_sie",
      body: "Guten Tag {{1}}, neu {{2}} Grüße",
    };
    const v4 = {
      name: "pg_review_request_v4_sie",
      body: "Guten Tag {{1}}, hier ist {{2}}. {{3}} Danke",
    };
    expect(rankTemplates([v2], "review_request", "sie", k)).toBeNull();
    expect(rankTemplates([v2, v3], "review_request", "sie", k)?.tpl.name).toBe("pg_review_request_v3_sie");
    expect(rankTemplates([v3, v4], "review_request", "sie", k)?.tpl.name).toBe("pg_review_request_v4_sie");
  });

  it("je Kunde neu einzureichen: 33 Vorlagen (mit Bestand und Empfehlungen 51)", () => {
    const neu = (o: Parameters<typeof purposesFor>[0]) => plannedTemplates(purposesFor(o)).filter((t) => BERATER_PLATZHALTER_AB[t.purpose]).length;
    // + termin_nicht_erreicht (Ole, 19.12.2026) in Du, Sie, Sie ohne Namen
    // + reminder_angebot, reminder_soon_angebot, termin_morgen (Ole, 20.12.2026) je in Du, Sie, Sie ohne Namen
    expect(neu({ bestand: false })).toBe(45);
    expect(neu({ bestand: true, empfehlung: true, makler: true })).toBe(63);
  });
});
