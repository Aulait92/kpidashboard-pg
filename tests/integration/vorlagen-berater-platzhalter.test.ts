// Berater als Meta-Platzhalter in den WhatsApp-Vorlagen (Ole, 08.12.2026, Kundenfall CL Capital Living: Vorlagen nannten
// immer den Inhaber „Herr Grzella“, obwohl die Beraterin Lisa den Lead bearbeitet), gegen die Test-DB; WhatsApp simuliert:
//   neue Fassung freigegeben → der zuständige Berater des Leads als Parameter (Sie voller Name bzw. Herr/Frau Nachname,
//   Du Vorname), ohne Zuständigen der Inhaber laut Anbieterangaben
//   nur die bisherige Fassung freigegeben → genau deren alte Parameter (keine legacyParams einer viel älteren Fassung)
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const waSend = vi.fn(async (..._a: unknown[]) => ({
  messageId: `wamid.${Math.random().toString(36).slice(2)}`,
}));
vi.mock("@/lib/whatsapp/dialog360", async (orig) => {
  const real = await orig<typeof import("@/lib/whatsapp/dialog360")>();
  return {
    ...real,
    sendText: (...a: unknown[]) => waSend("text", ...a),
    sendTemplate: (...a: unknown[]) => waSend("template", ...a),
    sendButtons: (...a: unknown[]) => waSend("buttons", ...a),
  };
});
vi.mock("@/lib/push", () => ({
  sendToAdmins: async () => ({ sent: 1, removed: 0, errors: [] }),
  sendToBuyersOfCustomer: async () => ({ sent: 1, removed: 0, errors: [] }),
  sendToUser: async () => ({ sent: 1, removed: 0, errors: [] }),
}));

import { prisma } from "@/lib/prisma";
import { encryptSecret } from "@/lib/encryption";
import { FRUEHERER_TEXT, mitBeraterPlatzhaltern, sendWhatsAppNotice, type NoticePurpose, type TemplateForm } from "@/lib/whatsapp/templates";
import { sendBookingConfirmation } from "@/lib/whatsapp/reminders";
import { templateBodyFor, templateNameFor, templateNamesOf, TEMPLATE_VERSION } from "@/lib/whatsapp/template-plan";
import { cleanupCustomer, makeBuyer, makeCustomer, requireTestDb } from "./db";

const HOUR = 3600_000;
let seq = 0;
const newPhone = () => `4917${String(Date.now()).slice(-6)}${String(++seq).padStart(3, "0")}`;
type Call = [string, string, string, string, string, { type: string; parameters: { text: string }[] }[]];
const bodyParams = (i = 0) => ((waSend.mock.calls[i] as Call)[5].find((c) => c.type === "body")?.parameters ?? []).map((p) => p.text);
const tplName = (i = 0) => (waSend.mock.calls[i] as Call)[3];

describe("Vorlagen mit dem zuständigen Berater als Platzhalter", () => {
  let sie = "";
  let du = "";
  let lisa = "";
  // Inhaber laut Anbieterangaben: so wurden die Vorlagen bisher je Kunde eingereicht (Person fest im Text)
  const inhaber = templateNamesOf("CL Capital Living GmbH", ", Ihr Versicherungsmakler", "Karsten Grzella", "Herr");

  async function freigeben(
    customerId: string,
    purpose: NoticePurpose,
    forms: TemplateForm[],
    opts: { version?: string; body?: (f: TemplateForm) => string } = {},
  ) {
    for (const form of forms) {
      await prisma.messageTemplate.create({
        data: {
          customerId,
          name: templateNameFor(purpose, opts.version ?? TEMPLATE_VERSION, form),
          purpose,
          category: "marketing",
          status: "approved",
          auto: true,
          body: opts.body ? opts.body(form) : templateBodyFor(purpose, inhaber, form),
        },
      });
    }
  }
  async function lead(customerId: string, extra: Record<string, unknown> = {}) {
    const phone = newPhone();
    const l = await prisma.lead.create({
      data: {
        customerId,
        name: "Katrin Wolf",
        phone,
        status: "Im Gespräch",
        formData: [{ label: "Anrede", value: "Frau" }],
        ...extra,
      },
    });
    // Fenster zu: nur Vorlagen
    await prisma.conversation.create({
      data: {
        customerId,
        leadId: l.id,
        contactPhone: phone,
        contactName: "Katrin Wolf",
        windowExpiresAt: new Date(Date.now() - 5 * HOUR),
        lastMessageAt: new Date(),
      },
    });
    return l;
  }
  const notice = (customerId: string, l: { id: string; phone: string | null }, purpose: NoticePurpose, params: string[], extra: Record<string, unknown> = {}) =>
    sendWhatsAppNotice({
      customerId,
      to: l.phone!,
      purpose,
      params,
      text: "Freitext",
      leadId: l.id,
      contactName: "Katrin Wolf",
      anrede: { fullName: "Katrin Wolf", salutation: "Frau" },
      manuell: true,
      ...extra,
    });

  beforeAll(async () => {
    requireTestDb();
    process.env.ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString("base64");
    const r = Math.random().toString(36).slice(2, 8);
    sie = (
      await makeCustomer({
        name: `CL Capital Living GmbH ${r}`,
        leadAddress: "sie",
        vermittlerTyp: "makler",
      })
    ).id;
    du = (
      await makeCustomer({
        name: `CL Capital Living GmbH ${r} du`,
        leadAddress: "du",
        vermittlerTyp: "makler",
      })
    ).id;
    for (const id of [sie, du]) {
      await prisma.whatsAppAccount.create({
        data: {
          customerId: id,
          status: "connected",
          phoneNumberId: `pnid-bp-${id}`,
          apiKeyEnc: encryptSecret("k"),
        },
      });
      await prisma.erstinformation.create({
        data: {
          customerId: id,
          token: `bp-${id}`,
          name: "Karsten Grzella",
          anrede: "Herr",
          firma: "CL Capital Living GmbH",
          anschrift: "Hauptstr. 1, 10115 Berlin",
        },
      });
    }
    const u = await makeBuyer(sie, "advisor");
    lisa = (
      await prisma.user.update({
        where: { id: u.id },
        data: { displayName: "Lisa Leinweber" },
      })
    ).id;
  });
  afterAll(async () => {
    await cleanupCustomer(sie);
    await cleanupCustomer(du);
  });
  beforeEach(() => waSend.mockClear());

  it("Nachfassen v6: Lead bei Lisa → „Lisa Leinweber“ statt des Inhabers; bis zur Freigabe die v5 mit ihren drei Werten", async () => {
    // Nur die bisherige v5 freigegeben (vor 08.12.2026 eingereicht: Person fest „Herrn Grzella“, Terminvorschläge)
    const v5 = "hier ist nochmal der digitale KI-Assistent von CL Capital Living GmbH. Für ein kurzes Gespräch mit Herrn Grzella hätte ich zwei Zeiten frei:";
    await freigeben(sie, "followup", ["sie", "sie_ohne_name"], {
      version: "v5",
      body: (f) =>
        f === "sie_ohne_name" ? `Guten Tag, ${v5} {{1}} oder {{2}}. Passt eine davon?` : `Guten Tag {{1}}, ${v5} {{2}} oder {{3}}. Passt eine davon?`,
    });
    const l = await lead(sie, { assignedUserId: lisa });
    // legacyParams (nur der Name) gehören zu Fassungen vor den Terminvorschlägen, nicht zur v5
    await notice(sie, l, "followup", ["Katrin", "Di., 15.12. um 10:00 Uhr", "Mi., 16.12. um 16:00 Uhr"], {
      legacyParams: ["Katrin"],
      buttonPayloads: ["slot:a", "slot:b", "slot:andere"],
    });
    expect(tplName()).toBe("pg_followup_v5_sie");
    expect(bodyParams()).toEqual(["Frau Wolf", "Di., 15.12. um 10:00 Uhr", "Mi., 16.12. um 16:00 Uhr"]);

    // v6 freigegeben: Berater als {{2}}
    await freigeben(sie, "followup", ["sie", "sie_ohne_name"]);
    const v6 = await prisma.messageTemplate.findFirstOrThrow({
      where: { customerId: sie, name: "pg_followup_v6_sie" },
    });
    expect(v6.body).toContain("Gespräch mit {{2}} hätte ich");
    expect(v6.body).not.toMatch(/Grzella|Karsten/);
    waSend.mockClear();
    await notice(sie, l, "followup", ["Katrin", "Di., 15.12. um 10:00 Uhr", "Mi., 16.12. um 16:00 Uhr"], { legacyParams: ["Katrin"] });
    expect(tplName()).toBe("pg_followup_v6_sie");
    expect(bodyParams()).toEqual(["Frau Wolf", "Lisa Leinweber", "Di., 15.12. um 10:00 Uhr", "Mi., 16.12. um 16:00 Uhr"]);
    const msg = await prisma.message.findFirstOrThrow({
      where: { purpose: "followup", conversation: { leadId: l.id } },
      orderBy: { createdAt: "desc" },
    });
    expect(msg.body).toContain("Gespräch mit Lisa Leinweber hätte ich zwei Zeiten frei");
    expect(msg.body).not.toMatch(/Grzella/);
  });

  it("ohne zuständigen Berater: der Inhaber laut Anbieterangaben (Sie „Herrn Grzella“), Du der Vorname", async () => {
    const l = await lead(sie);
    await freigeben(sie, "followup_noshow", ["sie", "sie_ohne_name"]);
    await notice(sie, l, "followup_noshow", ["Katrin"]);
    expect(tplName()).toBe("pg_followup_noshow_v6_sie");
    expect(bodyParams()).toEqual(["Frau Wolf", "Herrn Grzella"]);

    const ld = await lead(du);
    await freigeben(du, "followup_noshow", ["du"]);
    waSend.mockClear();
    await notice(du, ld, "followup_noshow", ["Katrin"]);
    expect(tplName()).toBe("pg_followup_noshow_v6");
    expect(bodyParams()).toEqual(["Katrin", "Karsten"]);
  });

  it("Terminbestätigung v7: Berater zweimal (Dativ und Nominativ), aus dem Absender sendBookingConfirmation", async () => {
    const l = await lead(sie, { assignedUserId: lisa });
    // v7 noch freigegeben, v8 noch nicht: Text und Reihenfolge der v7 (FRUEHERER_TEXT)
    const v7 = mitBeraterPlatzhaltern(`Guten Tag {{1}}, ${FRUEHERER_TEXT.booking_confirmation![7].sie}`);
    await freigeben(sie, "booking_confirmation", ["sie"], { version: "v7", body: () => v7 });
    await sendBookingConfirmation({
      customerId: sie,
      to: l.phone!,
      name: "Katrin Wolf",
      leadId: l.id,
      startsAt: new Date(Date.now() + 48 * HOUR),
      mode: "phone",
      meetUrl: null,
    });
    expect(tplName()).toBe("pg_booking_confirmation_v7_sie");
    const p = bodyParams();
    expect(p).toHaveLength(6);
    expect(p[0]).toBe("Frau Wolf");
    expect(p[1]).toBe("Lisa Leinweber");
    expect(p[5]).toBe("Lisa Leinweber");
    const msg = await prisma.message.findFirstOrThrow({
      where: {
        purpose: "booking_confirmation",
        conversation: { leadId: l.id },
      },
    });
    expect(msg.body).toMatch(/^Guten Tag Frau Wolf, Ihr Termin bei Lisa Leinweber ist bestätigt: .* kann Lisa Leinweber Ihr Angebot schon vorbereiten/);
  });

  it("Bewertungsbitte v4: voller Name des Zuständigen; die freigegebene v3 darf bis zur Freigabe weiter raus", async () => {
    const l = await lead(sie, { assignedUserId: lisa });
    await prisma.messageTemplate.create({
      data: {
        customerId: sie,
        name: "pg_review_request_v3_sie",
        purpose: "review_request",
        category: "marketing",
        status: "approved",
        auto: true,
        body: "Guten Tag {{1}}, ich hoffe, Sie sind mit Ihrem neuen Vertrag gut versorgt. Wenn etwas nicht passt, antworten Sie mir einfach direkt hier, ich kümmere mich persönlich darum. Außerdem freue ich mich über Ihre ehrliche Bewertung bei Google: {{2}} Herzliche Grüße, Karsten Grzella",
      },
    });
    await notice(sie, l, "review_request", ["Katrin", "https://example.com/g"]);
    expect(tplName()).toBe("pg_review_request_v3_sie");
    expect(bodyParams()).toEqual(["Frau Wolf", "https://example.com/g"]);

    await freigeben(sie, "review_request", ["sie"]);
    waSend.mockClear();
    await notice(sie, l, "review_request", ["Katrin", "https://example.com/g"]);
    expect(tplName()).toBe("pg_review_request_v4_sie");
    expect(bodyParams()).toEqual(["Frau Wolf", "Lisa Leinweber", "https://example.com/g"]);
  });
});
