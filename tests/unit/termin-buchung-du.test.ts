// Öffentliche Vertriebs-Buchung /termin (Ole, 20.12.2026): eingebettet auf performancegrowth.de (einbetten=1) Du-Form wie
// die Webseite, direkt aufgerufen Sie-Form; Einstieg ohne Fachsprache; Agentur/Firma und Interesse freiwillig, Name,
// E-Mail, Telefon, Vertreter/Makler und Einwilligung bleiben Pflicht.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  booked: [] as { input: Record<string, unknown> }[],
}));

class Redirect extends Error {
  constructor(public url: string) {
    super("NEXT_REDIRECT");
  }
}
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
}));
vi.mock("@/lib/rate-limit", () => ({
  checkLimit: () => ({ ok: true }),
  requestIp: async () => "1.2.3.4",
}));
vi.mock("@/lib/vertrieb/buchung", async (orig) => ({
  ...(await orig<typeof import("@/lib/vertrieb/buchung")>()),
  loadBookingType: vi.fn(async () => ({
    slug: "meta-leads-call",
    active: true,
    thanksPage: true,
  })),
  verifyContactToken: () => null,
  bookSalesMeeting: vi.fn(async (o: { input: Record<string, unknown> }) => {
    calls.booked.push(o);
    return {
      ok: true,
      meetingId: "m1",
      manageToken: "tok_1234567890abcdef",
      startAt: new Date(),
      joinUrl: null,
    };
  }),
}));

import { parseBookingInput, TERMIN_CONSENT_TEXT } from "@/lib/vertrieb/buchung";
import { bookTerminAction } from "@/app/termin/actions";
import { TerminForm } from "@/components/termin/termin-form";
import {
  anspracheTermin,
  bestaetigungText,
  buchungsFehler,
  eingabeFehler,
  EINSTIEG,
  einstiegText,
  terminTexte,
} from "@/lib/vertrieb/termin-texte";

const GEDANKENSTRICH = /[–—]/;
const SIE = /\b(Sie|Ihr|Ihre|Ihren|Ihrem|Ihnen)\b/;
const DU = /\b(du|dein|deine|deinen|deinem|dir|dich)\b/i;

function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
}
const pflicht = {
  name: "Petra Muster",
  email: "petra@example.test",
  phone: "+49 151 1234567",
  role: "makler",
  consent: "on",
};

describe("Pflichtfelder der Buchung", () => {
  it("Agentur/Firma und Interesse sind freiwillig", () => {
    const r = parseBookingInput(form(pflicht));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.input.company).toBe("");
      expect(r.input.interest).toBe("");
      expect(r.input.role).toBe("makler");
    }
  });
  it("angegebene Firma und Sparte werden übernommen", () => {
    const r = parseBookingInput(
      form({ ...pflicht, company: " Agentur Muster ", interest: "Hund" }),
    );
    expect(r.ok && r.input.company).toBe("Agentur Muster");
    expect(r.ok && r.input.interest).toBe("Hund");
  });
  it("Name, E-Mail, Telefon, Vertreter/Makler und Einwilligung bleiben Pflicht", () => {
    for (const [feld, fehler] of [
      ["name", "name"],
      ["email", "email"],
      ["phone", "phone"],
      ["role", "role"],
      ["consent", "consent"],
    ] as const) {
      const { [feld]: _weg, ...rest } = pflicht;
      const r = parseBookingInput(form(rest));
      expect(r, feld).toEqual({ ok: false, error: fehler });
    }
  });
  it("Einwilligung im Wortlaut unverändert", () => {
    expect(TERMIN_CONSENT_TEXT).toBe(
      "Ich bin einverstanden, dass performancegrowth meine Angaben speichert, um den Termin mit mir durchzuführen und mich dazu per E-Mail, Telefon oder WhatsApp zu kontaktieren. Die Einwilligung kann ich jederzeit widerrufen.",
    );
  });
});

describe("Du eingebettet, Sie direkt", () => {
  it("einbetten=1 heißt Du, sonst Sie", () => {
    expect(anspracheTermin(true)).toBe("du");
    expect(anspracheTermin(false)).toBe("sie");
  });
  it("Einstieg ohne Fachsprache, in beiden Fassungen", () => {
    expect(EINSTIEG.du).toBe(
      "15 Minuten am Telefon mit Ole. Wir schauen gemeinsam, ob unsere Leads zu deinem Geschäft passen.",
    );
    expect(EINSTIEG.sie).toBe(
      "15 Minuten am Telefon mit Ole. Wir schauen gemeinsam, ob unsere Leads zu Ihrem Geschäft passen.",
    );
    const alt =
      "15 Minuten, kostenlos: Wir klären, ob planbare Neukunden über Meta für Sie passen.";
    expect(einstiegText(alt, "du")).toBe(EINSTIEG.du);
    expect(einstiegText(EINSTIEG.sie, "du")).toBe(EINSTIEG.du);
    expect(einstiegText(EINSTIEG.sie, "sie")).toBe(EINSTIEG.sie);
    // eigener Untertitel aus dem Admin bleibt
    expect(einstiegText("Live-Demo und Angebot.", "du")).toBe(
      "Live-Demo und Angebot.",
    );
    expect(einstiegText(null, "du")).toBeNull();
  });
  it("Texte und Fehlermeldungen: Du ohne Sie, Sie ohne Du, keine Gedankenstriche", () => {
    const du = [
      ...Object.values(terminTexte("du")),
      ...Object.values(eingabeFehler("du")),
      ...Object.values(buchungsFehler("du")),
      EINSTIEG.du,
    ];
    const sie = [
      ...Object.values(terminTexte("sie")),
      ...Object.values(eingabeFehler("sie")),
      ...Object.values(buchungsFehler("sie")),
      EINSTIEG.sie,
    ];
    for (const t of du) {
      expect(t, t).not.toMatch(SIE);
      expect(t, t).not.toMatch(GEDANKENSTRICH);
    }
    for (const t of sie) {
      expect(t, t).not.toMatch(DU);
      expect(t, t).not.toMatch(GEDANKENSTRICH);
    }
    expect(terminTexte("du").angaben).toBe("Deine Angaben");
    expect(terminTexte("sie").angaben).toBe("Ihre Angaben");
  });
  it("Bestätigung der Danke-Seite in Du nur für den Standardtext", () => {
    const sie =
      "Ich rufe Sie zur vereinbarten Zeit an. Wenn Sie mögen, sehen Sie sich vorher das kurze Video an.";
    expect(bestaetigungText(sie, "du")).toBe(
      "Ich rufe dich zur vereinbarten Zeit an. Wenn du magst, sieh dir vorher das kurze Video an.",
    );
    expect(bestaetigungText(sie, "sie")).toBe(sie);
    expect(bestaetigungText("Eigener Text.", "du")).toBe("Eigener Text.");
  });
});

describe("Server-Aktion bookTerminAction", () => {
  beforeEach(() => {
    calls.booked.length = 0;
  });
  const basis = {
    art: "meta-leads-call",
    start: "2027-01-05T09:00:00.000Z",
    rendered_at: "0",
  };

  it("Fehlermeldung eingebettet in Du", async () => {
    const r = await bookTerminAction(
      {},
      form({ ...basis, einbetten: "1", ...pflicht, name: "" }),
    );
    expect(r.error).toBe("Bitte gib deinen Vor- und Nachnamen an.");
  });
  it("Fehlermeldung direkt in Sie", async () => {
    const r = await bookTerminAction(
      {},
      form({ ...basis, ...pflicht, consent: "" }),
    );
    expect(r.error).toBe("Bitte bestätigen Sie die Einwilligung.");
  });
  it("bucht ohne Firma und Interesse und leitet eingebettet weiter", async () => {
    const err = await bookTerminAction(
      {},
      form({ ...basis, einbetten: "1", ...pflicht }),
    ).catch((e) => e);
    expect(err).toBeInstanceOf(Redirect);
    expect((err as Redirect).url).toBe(
      "/termin/danke/tok_1234567890abcdef?einbetten=1&gebucht=1",
    );
    expect(calls.booked).toHaveLength(1);
    expect(calls.booked[0].input).toMatchObject({
      company: "",
      interest: "",
      role: "makler",
      phone: "491511234567",
    });
  });
});

describe("Formular", () => {
  const days = [
    {
      ymd: "2027-01-05",
      weekday: "Di",
      date: "5.1.",
      long: "Dienstag, 5. Januar",
      slots: [{ start: "2027-01-05T09:00:00.000Z", time: "10:00" }],
    },
  ];
  const render = (labels?: { angaben: string; rolle: string }) =>
    renderToStaticMarkup(
      createElement(TerminForm, {
        action: async () => ({}),
        days,
        hidden: {},
        fields: true,
        // gewählte Uhrzeit vorbelegt, damit die Angaben sichtbar sind
        prefill: { start: days[0].slots[0].start } as { name?: string },
        interests: ["Hund"],
        consentText: TERMIN_CONSENT_TEXT,
        privacyUrl: "https://performancegrowth.de/datenschutz",
        submitLabel: "Termin buchen",
        labels,
      }),
    );

  it("Firma und Interesse ohne required, als optional beschriftet", () => {
    const html = render();
    expect(html).toContain("Agentur oder Firma (optional)");
    expect(html).toContain("Interesse (optional)");
    // Tag des Feldes (Reihenfolge der Attribute egal)
    const tag = (name: string) =>
      html.match(
        new RegExp(`<(?:input|select)[^>]*name="${name}"[^>]*>`),
      )?.[0] ?? "";
    expect(tag("company")).not.toContain("required");
    expect(tag("interest")).not.toContain("required");
    for (const pflichtFeld of ["name", "email", "role", "consent"])
      expect(tag(pflichtFeld), pflichtFeld).toContain("required");
    expect(html).toContain("Ihre Angaben");
    expect(html).toContain("Sie sind");
  });
  it("Überschriften eingebettet in Du", () => {
    const html = render({ angaben: "Deine Angaben", rolle: "Du bist" });
    expect(html).toContain("Deine Angaben");
    expect(html).toContain("Du bist");
    expect(html).not.toContain("Ihre Angaben");
  });
});
