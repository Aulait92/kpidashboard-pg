// Dokumente vom Kunden öffnen (Bug 01.12.2026, Kunde mit Inhaber und mehreren Beratern: „Dokumente lassen sich nicht
// öffnen“). Ursache: Inhaber ohne Zwei-Faktor-Login (AVV § 5). Der Dokumentname war dann kein Link, ein Klick tat nichts.
// Abgedeckt: Öffnen als Inhaber und als zugewiesener Berater (Liste → Route → signierter Link → Datei), Fehlerfälle
// (fremder Berater, anderer Mandant, abgelaufener Link, ohne Zwei-Faktor) und dass der Name ohne Zwei-Faktor zur Einrichtung führt.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

const st = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock("@/lib/buyer-context", () => ({ getBuyerContext: async () => st.ctx }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => ({ show: () => undefined }) }));

import { renderToStaticMarkup } from "react-dom/server";
import { prisma } from "@/lib/prisma";
import { encryptSecret } from "@/lib/encryption";
import { legeAb, setzeSpeicherFuerTests, signiereLink, type Speicher } from "@/lib/policen/ablage";
import { listUnterlagen } from "@/lib/policen/server";
import { GET as unterlageGET } from "@/app/api/buyer/leads/[id]/unterlagen/[docId]/route";
import { GET as dateiGET } from "@/app/api/buyer/policen/datei/route";
import { LeadFiles } from "@/components/lead-files";
import { UnterlagenVomKunden } from "@/components/unterlagen-vom-kunden";
import { cleanupCustomer, makeBuyer, makeCustomer, requireTestDb } from "./db";

const uid = () => Math.random().toString(36).slice(2, 10);
const PDF = Buffer.from("%PDF-1.4\n% Testdokument\n%%EOF");
const bucket = new Map<string, Buffer>();
const memory: Speicher = {
  put: async (k, b) => void bucket.set(k, b),
  get: async (k) => bucket.get(k) ?? null,
  del: async (ks) => ks.forEach((k) => bucket.delete(k)),
  list: async (p) => [...bucket.keys()].filter((k) => k.startsWith(p)).map((key) => ({ key, at: new Date(0) })),
};
const ABLAGE_ENV = {
  POLICEN_S3_ENDPOINT: "https://test789.eu.r2.cloudflarestorage.com",
  POLICEN_S3_BUCKET: "pg-policen-eu",
  POLICEN_S3_ACCESS_KEY_ID: "id",
  POLICEN_S3_SECRET_ACCESS_KEY: "secret",
  POLICEN_SCHLUESSEL: Buffer.alloc(32, 21).toString("base64"),
};

describe("Dokumente vom Kunden öffnen (Inhaber, Berater, Fehlerfälle)", () => {
  const kunden: string[] = [];
  let customerId = "";
  let inhaber = "";
  let inhaberOhne2fa = "";
  let berater = "";
  let fremderBerater = "";
  let leadId = "";
  let docId = "";
  let fremderKunde = "";
  let fremderInhaber = "";

  const ctxFuer = (userId: string, teamRole: "owner" | "advisor", cid = customerId) => ({ customerId: cid, email: "x@test.de", preview: false, userId, teamRole });
  const mit2fa = (id: string) => prisma.user.update({ where: { id }, data: { totpEnabledAt: new Date(), totpSecretEnc: encryptSecret("JBSWY3DPEHPK3PXP") } });

  /** Klick auf das Dokument wie im Browser: Route → 303 auf den signierten Link → Datei. */
  async function oeffne(download = false) {
    const r = await unterlageGET(new Request(`http://localhost/api/buyer/leads/${leadId}/unterlagen/${docId}${download ? "?download=1" : ""}`), { params: Promise.resolve({ id: leadId, docId }) });
    if (r.status !== 303) return { schritt1: r.status, location: null as string | null, datei: null as Response | null };
    const location = r.headers.get("location")!;
    if (!location.startsWith("/api/buyer/policen/datei?")) return { schritt1: 303, location, datei: null };
    return { schritt1: 303, location, datei: await dateiGET(new Request(`http://localhost${location}`)) };
  }

  beforeAll(async () => {
    requireTestDb();
    process.env.ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString("base64");
    Object.assign(process.env, ABLAGE_ENV);
    setzeSpeicherFuerTests(memory);
    const c = await makeCustomer({ name: `Agentur Öffnen ${uid()}` });
    customerId = c.id;
    kunden.push(c.id);
    inhaber = (await makeBuyer(customerId, "owner")).id;
    inhaberOhne2fa = (await makeBuyer(customerId, "owner")).id;
    berater = (await makeBuyer(customerId, "advisor")).id;
    fremderBerater = (await makeBuyer(customerId, "advisor")).id;
    for (const id of [inhaber, berater, fremderBerater]) await mit2fa(id);
    const f = await makeCustomer({ name: `Andere Agentur ${uid()}` });
    fremderKunde = f.id;
    kunden.push(f.id);
    fremderInhaber = (await makeBuyer(fremderKunde, "owner")).id;
    await mit2fa(fremderInhaber);

    const lead = await prisma.lead.create({ data: { customerId, name: "Test Kontakt", phone: `4917${Date.now().toString().slice(-8)}`, source: "Privatschutz", status: "Termin gebucht", assignedUserId: berater } });
    leadId = lead.id;
    const { storageKey, dateiSchluessel } = await legeAb(customerId, leadId, PDF);
    const d = await prisma.leadDocument.create({
      data: { customerId, leadId, status: "gespeichert", mimeType: "application/pdf", fileName: "Unterlage.pdf", size: PDF.length, storageKey, dateiSchluessel, virenStatus: "sauber", kind: "police", gesundheitsbezug: true, consentAt: new Date() },
    });
    docId = d.id;
  });
  afterAll(async () => {
    setzeSpeicherFuerTests(null);
    for (const k of Object.keys(ABLAGE_ENV)) delete process.env[k];
    for (const id of kunden) await cleanupCustomer(id);
  });
  beforeEach(() => {
    st.ctx = null;
  });

  it("Inhaber mit Zwei-Faktor: Liste bietet Öffnen an, Klick liefert die Datei (inline bzw. Download), Abruf protokolliert", async () => {
    expect((await listUnterlagen(leadId, { preview: false, userId: inhaber }))[0]).toMatchObject({ id: docId, ansehen: true, gesperrt: null });
    st.ctx = ctxFuer(inhaber, "owner");
    const r = await oeffne();
    expect(r.datei?.status).toBe(200);
    expect(r.datei?.headers.get("content-type")).toBe("application/pdf");
    expect(r.datei?.headers.get("content-disposition")).toMatch(/^inline;/);
    expect(Buffer.from(await r.datei!.arrayBuffer()).equals(PDF)).toBe(true);
    const dl = await oeffne(true);
    expect(dl.datei?.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(await prisma.auditLog.count({ where: { action: "policen.abruf", entityId: docId, actorId: inhaber } })).toBe(2);
  });

  it("zugewiesener Berater mit Zwei-Faktor: öffnet die Datei", async () => {
    expect((await listUnterlagen(leadId, { preview: false, userId: berater }))[0]).toMatchObject({ ansehen: true, gesperrt: null });
    st.ctx = ctxFuer(berater, "advisor");
    const r = await oeffne();
    expect(r.datei?.status).toBe(200);
    expect(Buffer.from(await r.datei!.arrayBuffer()).equals(PDF)).toBe(true);
  });

  it("Fehlerfälle: fremder Berater, anderer Mandant, Link eines anderen Logins, abgelaufener Link, kein Login", async () => {
    st.ctx = ctxFuer(fremderBerater, "advisor");
    expect((await oeffne()).schritt1).toBe(404);
    st.ctx = ctxFuer(fremderInhaber, "owner", fremderKunde);
    expect((await oeffne()).schritt1).toBe(404);
    // Signierter Link gilt nur für den Login, für den er ausgestellt ist
    st.ctx = ctxFuer(fremderBerater, "advisor");
    const t = signiereLink({ leadId, docId, userId: inhaber, download: false });
    expect((await dateiGET(new Request(`http://localhost/api/buyer/policen/datei?t=${encodeURIComponent(t)}`))).status).toBe(404);
    st.ctx = ctxFuer(inhaber, "owner");
    const alt = signiereLink({ leadId, docId, userId: inhaber, download: false }, Date.now() - 10 * 60 * 1000);
    expect((await dateiGET(new Request(`http://localhost/api/buyer/policen/datei?t=${encodeURIComponent(alt)}`))).status).toBe(410);
    st.ctx = null;
    expect((await oeffne()).schritt1).toBe(404);
  });

  it("Inhaber ohne Zwei-Faktor: keine Datei, aber Klick auf den Namen führt zur Einrichtung und zurück (statt nichts zu tun)", async () => {
    const liste = await listUnterlagen(leadId, { preview: false, userId: inhaberOhne2fa });
    expect(liste[0]).toMatchObject({ ansehen: false, gesperrt: "zwei_faktor" });
    st.ctx = ctxFuer(inhaberOhne2fa, "owner");
    const r = await oeffne();
    expect(r.datei).toBeNull();
    expect(r.location).toBe(`/buyer/konto/sicherheit/zwei-faktor?zurueck=${encodeURIComponent(`/buyer/leads/${leadId}#dokumente`)}`);

    const einrichten = `/buyer/konto/sicherheit/zwei-faktor?zurueck=${encodeURIComponent(`/buyer/leads/${leadId}#dokumente`)}`;
    // Kontakt (Karte „Dokumente“): Name ist ein Link zur Einrichtung
    const kontakt = renderToStaticMarkup(createElement(LeadFiles, { leadId, files: [], unterlagen: liste }));
    expect(kontakt).toContain(`<a href="${einrichten}" class="block hover:text-[color:var(--brand)]" data-zwei-faktor-einrichten="true"><span class="block truncate text-[15px] font-medium">Unterlage.pdf</span>`);
    expect(kontakt).toContain("Zum Öffnen Zwei-Faktor einrichten");
    expect(kontakt).not.toContain(`/unterlagen/${docId}"`);
    // Terminvorbereitung (aufgeklappt und eingeklappt): ebenso
    for (const eingeklappt of [false, true]) {
      const vorbereitung = renderToStaticMarkup(createElement(UnterlagenVomKunden, { leadId, unterlagen: liste, eingeklappt, offen: true }));
      expect(vorbereitung).toMatch(new RegExp(`<a href="${einrichten.replace(/[?%]/g, "\\$&")}"[^>]*data-zwei-faktor-einrichten="true"><span class="block truncate">Unterlage.pdf</span>`));
      expect(vorbereitung).not.toContain(`/unterlagen/${docId}"`);
    }

    // Mit Zwei-Faktor: Name verlinkt auf das Dokument
    const mit = renderToStaticMarkup(createElement(LeadFiles, { leadId, files: [], unterlagen: await listUnterlagen(leadId, { preview: false, userId: inhaber }) }));
    expect(mit).toContain(`href="/api/buyer/leads/${leadId}/unterlagen/${docId}"`);
    expect(mit).not.toContain("data-zwei-faktor-einrichten");
  });
});
