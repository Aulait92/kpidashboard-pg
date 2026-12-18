import { describe, expect, it } from "vitest";
import { betragZahl, crmWebhookBody, isoDatum } from "@/lib/ppl/delivery";
import { templateValues } from "@/lib/ppl/template";

describe("Webhook-Format „crm“ (Ole, 18.12.2026, Thomas Huck)", () => {
  it("PKV-Lead in genau den Feldern des CRM", () => {
    const tv = templateValues({
      id: "l1",
      name: "Max Mustermann",
      phone: "4917612345678",
      email: "max@example.de",
      answers: [
        { label: "Geburtsdatum", value: "15.03.1985" },
        { label: "PLZ", value: "70173" },
        { label: "Ort", value: "Stuttgart" },
        { label: "Situation", value: "Angestellt" },
        { label: "Aktuelle Versicherung", value: "Allianz" },
        { label: "Wie lange in PKV?", value: "5 Jahre" },
        { label: "Monatlicher Beitrag", value: "650 €" },
      ],
    });
    expect(crmWebhookBody({ ...tv, email: "max@example.de", telefon: "+4917612345678" })).toEqual({
      first_name: "Max",
      last_name: "Mustermann",
      email: "max@example.de",
      phone: "+4917612345678",
      birthday: "1985-03-15",
      address_zip: "70173",
      address_city: "Stuttgart",
      berufsgruppe: "Angestellt",
      custom_fields: { aktuelle_versicherung: "Allianz", wie_lange_pkv: "5 Jahre", aktueller_monatsbeitrag: "650" },
    });
  });

  it("fehlende Angaben als null, Datum und Betrag normiert", () => {
    expect(crmWebhookBody({ vorname: "Anna" }).custom_fields.aktueller_monatsbeitrag).toBeNull();
    expect(crmWebhookBody({ vorname: "Anna" }).birthday).toBeNull();
    expect(isoDatum("1985-03-15T00:00:00Z")).toBe("1985-03-15");
    expect(isoDatum("5.3.1985")).toBe("1985-03-05");
    expect(betragZahl("1.250,50 €")).toBe("1250.5");
    expect(betragZahl("850")).toBe("850");
  });
});
