// Impressum automatisch von der Webseite (lib/impressum-auto.ts): Freemail-Ausschluss, Reihenfolge der Quellen,
// kein Doppelabruf (Merker autoVersuchAt), Eingabe nur der Webseite.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { st } = vi.hoisted(() => ({
  st: { websiteInfo: null as unknown, kontakt: null as { url: string | null; email: string | null } | null, users: [] as { email: string }[], updates: 0 },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    onboarding: {
      findUnique: async () => ({ id: "ob1", websiteInfo: st.websiteInfo }),
      update: async ({ data }: { data: { websiteInfo: unknown } }) => {
        st.updates++;
        st.websiteInfo = data.websiteInfo;
        return {};
      },
    },
    salesContact: { findUnique: async () => st.kontakt },
    user: { findMany: async () => st.users },
  },
}));
vi.mock("@/lib/impressum-fehlt", () => ({ impressumFehltErledigt: async () => undefined }));
vi.mock("@/lib/impressum", () => ({ readImpressum: async () => ({}) }));

import { autoVersuchNoetig, impressumAutomatisch, impressumVonWebseite, webseiteAusEmail, webseitenQuelle } from "@/lib/impressum-auto";
import type { ImpressumInfo } from "@/lib/impressum";

const info = (impressumUrl: string | null, extra: Partial<ImpressumInfo> = {}): ImpressumInfo => ({
  sourceUrl: "x",
  impressumUrl,
  privacyUrl: null,
  companyName: "Agentur Muster",
  representative: null,
  address: "Musterweg 1, 12345 Musterstadt",
  phone: null,
  email: null,
  registerNumber: null,
  registerType: null,
  chamber: "IHK Berlin",
  missing: [],
  checkedAt: "2026-12-19T10:00:00.000Z",
  ...extra,
});

describe("Impressum automatisch", () => {
  beforeEach(() => {
    st.websiteInfo = null;
    st.kontakt = null;
    st.users = [];
    st.updates = 0;
  });

  it("keine Webseite aus Freemail-Adressen", () => {
    for (const e of ["max@gmail.com", "a@web.de", "b@gmx.de", "c@t-online.de", "d@outlook.com", "e@hotmail.de", "f@icloud.com", "g@yahoo.de", "h@freenet.de", "i@posteo.de", "j@mail.de"]) {
      expect(webseiteAusEmail(e)).toBeNull();
    }
    expect(webseiteAusEmail("info@agentur-muster.de")).toBe("agentur-muster.de");
    expect(webseiteAusEmail("ole@mail.agentur-muster.de")).toBe("agentur-muster.de");
    expect(webseiteAusEmail("kaputt")).toBeNull();
    expect(webseiteAusEmail("x@kunde.invalid")).toBeNull();
  });

  it("Quellen der Reihe nach: Vertriebskontakt-Adresse, E-Mail des Kunden, E-Mail des Vertriebskontakts", () => {
    expect(webseitenQuelle({ kontaktUrl: "muster.de", kundenEmails: ["a@kunde.de"], kontaktEmail: "b@kontakt.de" })).toBe("muster.de");
    expect(webseitenQuelle({ kontaktUrl: null, kundenEmails: ["a@gmail.com", "a@kunde.de"], kontaktEmail: "b@kontakt.de" })).toBe("kunde.de");
    expect(webseitenQuelle({ kontaktUrl: " ", kundenEmails: ["a@gmx.de"], kontaktEmail: "b@kontakt.de" })).toBe("kontakt.de");
    expect(webseitenQuelle({ kundenEmails: ["a@gmx.de"], kontaktEmail: "b@web.de" })).toBeNull();
  });

  it("einmal versuchen, gefundene Angaben übernehmen, danach kein zweiter Abruf", async () => {
    st.kontakt = { url: null, email: "b@web.de" };
    st.users = [{ email: "ole@agentur-muster.de" }];
    const lesen = vi.fn(async () => info("https://agentur-muster.de/impressum"));
    expect(await impressumAutomatisch("c1", { lesen, fristMs: 1000 })).toBe("gefunden");
    expect(lesen).toHaveBeenCalledWith("agentur-muster.de");
    expect(st.websiteInfo).toMatchObject({ impressumUrl: "https://agentur-muster.de/impressum", companyName: "Agentur Muster", chamber: "IHK Berlin", autoQuelle: "agentur-muster.de" });
    expect(autoVersuchNoetig(st.websiteInfo)).toBe(false);
    expect(await impressumAutomatisch("c1", { lesen })).toBe("schon_versucht");
    expect(lesen).toHaveBeenCalledTimes(1);
  });

  it("nichts gefunden bzw. keine Quelle: Merker gesetzt, kein erneuter Versuch", async () => {
    st.users = [{ email: "a@gmail.com" }];
    const lesen = vi.fn(async () => info(null));
    expect(await impressumAutomatisch("c1", { lesen })).toBe("keine_quelle");
    expect(lesen).not.toHaveBeenCalled();
    expect(await impressumAutomatisch("c1", { lesen })).toBe("schon_versucht");

    st.websiteInfo = { sourceUrl: "alt.de", error: "Website nicht erreichbar." };
    st.kontakt = { url: "alt.de", email: null };
    expect(await impressumAutomatisch("c1", { lesen })).toBe("nicht_gefunden");
    expect(await impressumAutomatisch("c1", { lesen })).toBe("schon_versucht");
    expect(lesen).toHaveBeenCalledTimes(1);
  });

  it("vorhandene Impressum-Adresse: kein Abruf", async () => {
    st.websiteInfo = { impressumUrl: "https://da.de/impressum" };
    const lesen = vi.fn(async () => info("https://neu.de/impressum"));
    expect(await impressumAutomatisch("c1", { lesen })).toBe("schon_versucht");
    expect(lesen).not.toHaveBeenCalled();
  });

  it("Frist überschritten: Seite wartet nicht, Ergebnis wird nachgetragen", async () => {
    st.users = [{ email: "ole@langsam.de" }];
    let fertig: (i: ImpressumInfo) => void = () => {};
    const lesen = vi.fn(() => new Promise<ImpressumInfo>((r) => (fertig = r)));
    expect(await impressumAutomatisch("c1", { lesen, fristMs: 5 })).toBe("spaeter");
    fertig(info("https://langsam.de/impressum"));
    await new Promise((r) => setTimeout(r, 10));
    expect(st.websiteInfo).toMatchObject({ impressumUrl: "https://langsam.de/impressum" });
  });

  it("nur die Webseite eingetippt: Impressum dort gesucht; nicht gefunden: null (Eingabe gilt wie bisher)", async () => {
    expect(await impressumVonWebseite("c1", "agentur-muster.de", { lesen: async () => info("https://agentur-muster.de/impressum") })).toBe("https://agentur-muster.de/impressum");
    expect(st.websiteInfo).toMatchObject({ impressumUrl: "https://agentur-muster.de/impressum", address: "Musterweg 1, 12345 Musterstadt" });
    st.websiteInfo = null;
    expect(await impressumVonWebseite("c1", "leer.de", { lesen: async () => info(null) })).toBeNull();
    expect(st.websiteInfo).toBeNull();
  });
});
