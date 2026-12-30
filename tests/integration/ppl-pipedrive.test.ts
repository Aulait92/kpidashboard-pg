// Pay-per-Lead ins Pipedrive des Käufers (Ole, 01.12.2026, lib/ppl/pipedrive.ts) mit gemockter Pipedrive-API:
// Lieferung (Person, Deal, Notiz), Idempotenz, Wiederholung, Tieralter-Filter (Marco bis 4, CL über 4 kostenlos),
// fehlendes Alter, Tagesdeckel, kostenlose Leads, Reklamation per Webhook und Abgleich (Prüfung, Ersatz, kein Doppelzählen).
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Ohne Tagesziel (Ole, 14.12.2026: Leads gleichmäßig bis Freitag), sonst hängt das Ergebnis vom Wochentag des Laufs ab;
// das Tagesziel selbst prüft tests/unit
vi.mock("@/lib/ppl/verteilung", async (orig) => ({ ...(await orig<typeof import("@/lib/ppl/verteilung")>()), tagesZiel: () => null }));

import { prisma } from "@/lib/prisma";
import { ingestPoolLead, quotaFor } from "@/lib/ppl/engine";
import { weekRange } from "@/lib/ppl/periods";
import { decideStorno } from "@/lib/ppl/storno";
import { cleanupCustomer, makeCustomer, requireTestDb } from "./db";

process.env.ENCRYPTION_KEY ??= randomBytes(32).toString("base64");

const run = String(Math.floor(Math.random() * 1e5)).padStart(5, "0");
const product = `Katzenkrankenversicherung-T${run}`;
const TOKEN = "a".repeat(32) + run;

// ─── Fake-Pipedrive ────────────────────────────────────────────────────────
type Deal = { id: number; title: string; person_id: number; pipeline_id: number; stage_id: number };
const pd = {
  persons: [] as { id: number; name: string; phone: string[]; email: string[] }[],
  deals: [] as Deal[],
  notes: [] as { id: number; deal_id: number; content: string }[],
  webhooks: [] as { id: number; subscription_url: string }[],
  seq: 100,
  failNext: new Set<string>(),
  calls: [] as string[],
};
const STAGE_NEU = 70;
const STAGE_REK = 71;
const json = (data: unknown, status = 200, more?: unknown) =>
  new Response(JSON.stringify(status < 400 ? { success: true, data, ...(more ? { additional_data: { pagination: more } } : {}) } : { success: false, error: "kaputt" }), { status, headers: { "content-type": "application/json" } });

async function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input instanceof Request ? input.url : input));
  if (url.host !== "api.pipedrive.com") return new Response("{}", { status: 200 });
  if (url.searchParams.get("api_token") !== TOKEN) return json(null, 401);
  const method = init?.method ?? "GET";
  const path = url.pathname.replace(/^\/v1/, "");
  const key = `${method} ${path.replace(/\d+/g, ":id")}`;
  pd.calls.push(key);
  if (pd.failNext.has(key)) {
    pd.failNext.delete(key);
    return json(null, 500);
  }
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (key === "GET /users/me") return json({ id: 1, company_domain: "marcorutschversicherungen" });
  if (key === "GET /pipelines") return json([{ id: 1, name: "Sales" }, { id: 7, name: "Tierleads – Allianz" }]);
  if (key === "GET /stages") return json([{ id: STAGE_NEU, name: "Neuer Tierlead", pipeline_id: 7 }, { id: STAGE_REK, name: "Reklamation", pipeline_id: 7 }]);
  if (key === "POST /webhooks") {
    const w = { id: ++pd.seq, subscription_url: body.subscription_url };
    pd.webhooks.push(w);
    return json(w);
  }
  if (key === "DELETE /webhooks/:id") return json({ id: Number(path.split("/")[2]) });
  if (key === "GET /persons/search") {
    const term = url.searchParams.get("term") ?? "";
    const field = url.searchParams.get("fields");
    const hit = pd.persons.find((p) => (field === "phone" ? p.phone : p.email).includes(term));
    return json({ items: hit ? [{ item: { id: hit.id, name: hit.name } }] : [] });
  }
  if (key === "POST /persons") {
    const p = { id: ++pd.seq, name: body.name, phone: (body.phone ?? []).map((x: { value: string }) => x.value), email: (body.email ?? []).map((x: { value: string }) => x.value) };
    pd.persons.push(p);
    return json(p);
  }
  if (key === "GET /persons/:id/deals") return json(pd.deals.filter((d) => d.person_id === Number(path.split("/")[2])));
  if (key === "POST /deals") {
    const d = { id: ++pd.seq, title: body.title, person_id: body.person_id, pipeline_id: body.pipeline_id, stage_id: body.stage_id };
    pd.deals.push(d);
    return json(d);
  }
  if (key === "GET /deals/:id") return json(pd.deals.find((d) => d.id === Number(path.split("/")[2])) ?? null, pd.deals.some((d) => d.id === Number(path.split("/")[2])) ? 200 : 404);
  if (key === "GET /deals") return json(pd.deals.filter((d) => d.stage_id === Number(url.searchParams.get("stage_id"))), 200, { more_items_in_collection: false });
  if (key === "GET /notes") return json(pd.notes.filter((n) => n.deal_id === Number(url.searchParams.get("deal_id"))));
  if (key === "POST /notes") {
    const n = { id: ++pd.seq, deal_id: body.deal_id, content: body.content };
    pd.notes.push(n);
    return json(n);
  }
  return json(null, 404);
}

// ─── Leads ─────────────────────────────────────────────────────────────────
let n = 0;
const katze = (geburt: { monat?: string; jahr?: string } | null) => {
  n++;
  return {
    vorname: "Kira",
    nachname: `Katz${n}`,
    telefon: `01512${run}${String(n).padStart(2, "0")}`,
    email: `k${n}-${run}@test.local`,
    Tierart: "Katze",
    Tiername: `Minka${n}`,
    "Rasse (Tier)": "Europäisch Kurzhaar",
    ...(geburt?.monat ? { "Geburtsmonat (Tier)": geburt.monat } : {}),
    ...(geburt?.jahr ? { "Geburtsjahr (Tier)": geburt.jahr } : {}),
  };
};
const JUNG = { monat: "Mai", jahr: "2024" };
const ALT = { monat: "Mai", jahr: "2018" };

describe("Pay-per-Lead in Pipedrive", () => {
  let marco = "";
  let cl = "";
  let subMarco = "";
  let subCl = "";
  const prevAppUrl = process.env.APP_URL;
  beforeAll(async () => {
    requireTestDb();
    process.env.APP_URL = "https://app.test";
    vi.stubGlobal("fetch", fakeFetch);
    marco = (await makeCustomer()).id;
    cl = (await makeCustomer()).id;
    subMarco = (
      await prisma.leadSubscription.create({
        data: { customerId: marco, productKey: product, price: 8, period: "week", stornoErsatz: true, stornoReasons: ["Kein WhatsApp", "Falsche Nummer", "Katze zu alt"], delivery: "pipedrive", tierAlterBis: 4, freiLeads: 1, tagesLimit: 20 },
      })
    ).id;
    subCl = (await prisma.leadSubscription.create({ data: { customerId: cl, productKey: product, price: 0, period: "once", goal: 1000, tierAlterUeber: 4, delivery: "email", deliveryEmail: "cl@test.local" } })).id;
    const { start, end } = weekRange();
    await prisma.leadOrder.create({ data: { subscriptionId: subMarco, periodStart: start, periodEnd: end, quantity: 2, amount: 16, status: "paid" } });
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    if (prevAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = prevAppUrl;
    await prisma.poolLead.deleteMany({ where: { productKey: product } });
    await prisma.auditLog.deleteMany({ where: { customerId: { in: [marco, cl] } } });
    await cleanupCustomer(marco);
    await cleanupCustomer(cl);
  });

  let ersterLead = "";

  it("ohne Verbindung: nichts an Marco, Lead wartet mit klarem Grund", async () => {
    const r = await ingestPoolLead({ productKey: product, via: "test", fields: katze(JUNG) });
    expect(r.status).toBe("parked");
    expect(r.reason).toContain("Pipedrive nicht verbunden");
    expect(r.reason).toContain("Tier zu jung");
  });

  it("Verbinden ermittelt Pipeline und Stufen, legt den Webhook an und liefert Wartendes aus", async () => {
    const { verbinden } = await import("@/lib/ppl/pipedrive");
    expect(await verbinden(marco, "kurz", { id: "u" })).toMatchObject({ ok: false });
    expect(await verbinden(marco, "b".repeat(40), { id: "u" })).toMatchObject({ ok: false });
    expect(await verbinden(marco, TOKEN, { id: "u", email: "marco@test.local" })).toEqual({ ok: true });
    const v = await prisma.pipedriveVerbindung.findUniqueOrThrow({ where: { customerId: marco } });
    expect(v).toMatchObject({ pipelineId: 7, pipelineName: "Tierleads – Allianz", stageNeuId: STAGE_NEU, stageReklamationId: STAGE_REK, domain: "marcorutschversicherungen", status: "verbunden" });
    expect(v.tokenEnc).not.toContain(TOKEN);
    expect(pd.webhooks).toHaveLength(1);
    expect(pd.webhooks[0].subscription_url).toMatch(/^https:\/\/app\.test\/api\/ppl\/pipedrive\/[\w-]{20,}$/);
    // Der geparkte junge Lead ging mit dem Verbinden raus
    const leads = await prisma.lead.findMany({ where: { subscriptionId: subMarco }, include: { pipedriveLieferung: true } });
    expect(leads).toHaveLength(1);
    ersterLead = leads[0].id;
    expect(leads[0].pipedriveLieferung).toMatchObject({ status: "ok", versuche: 0 });
    expect(pd.persons).toHaveLength(1);
    expect(pd.deals).toHaveLength(1);
    expect(pd.deals[0]).toMatchObject({ pipeline_id: 7, stage_id: STAGE_NEU });
    expect(pd.deals[0].title).toMatch(/^TKV Katze - Kira Katz1 - .+ - k1-\d+@test\.local$/);
    expect(pd.notes).toHaveLength(1);
    expect(pd.notes[0].content).toContain("Tiername: Minka1");
    expect(pd.notes[0].content).toContain(`Lead-ID: ${ersterLead}`);
  });

  it("idempotent: erneute Zustellung legt nichts doppelt an", async () => {
    const { liefereAnPipedrive } = await import("@/lib/ppl/pipedrive");
    expect(await liefereAnPipedrive(ersterLead)).toMatchObject({ ok: true });
    expect(pd.deals).toHaveLength(1);
    expect(pd.notes).toHaveLength(1);
  });

  it("Fehler: Wiederholung im Cron findet den schon angelegten Deal und ergänzt nur die Notiz", async () => {
    pd.failNext.add("POST /notes");
    const r = await ingestPoolLead({ productKey: product, via: "test", fields: katze(JUNG) });
    expect(r.status).toBe("delivered");
    const l = await prisma.pipedriveLieferung.findUniqueOrThrow({ where: { leadId: r.leadId! } });
    expect(l).toMatchObject({ status: "fehler", versuche: 1 });
    expect(l.dealId).not.toBeNull();
    // Antwort auf „Deal anlegen“ ging verloren: Deal ist in Pipedrive, bei uns nicht gespeichert
    await prisma.pipedriveLieferung.update({ where: { id: l.id }, data: { dealId: null } });
    const { wiederholePipedrive } = await import("@/lib/ppl/pipedrive");
    const spaeter = new Date(Date.now() + 10 * 60_000);
    expect(await wiederholePipedrive(spaeter)).toMatchObject({ ok: 1 });
    expect(pd.deals).toHaveLength(2);
    expect(pd.notes).toHaveLength(2);
    expect(await prisma.pipedriveLieferung.findUniqueOrThrow({ where: { leadId: r.leadId! } })).toMatchObject({ status: "ok", dealId: l.dealId });
    // Zweiter Cron-Lauf: nichts mehr zu tun
    expect(await wiederholePipedrive(new Date(Date.now() + 20 * 60_000))).toMatchObject({ versucht: 0 });
  });

  it("Katze über 4 Jahre geht kostenlos an CL und zählt nicht bei Marco; ohne Alter wird zurückgehalten", async () => {
    const alt = await ingestPoolLead({ productKey: product, via: "test", fields: katze(ALT) });
    expect(alt.status).toBe("delivered");
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id: alt.leadId! }, include: { revenues: true } });
    expect(lead.customerId).toBe(cl);
    expect(lead.subscriptionId).toBe(subCl);
    expect(lead.revenues.map((x) => Number(x.amount))).toEqual([0]);
    expect(pd.deals).toHaveLength(2);

    const ohne = await ingestPoolLead({ productKey: product, via: "test", fields: katze(null) });
    expect(ohne.status).toBe("parked");
    expect(ohne.reason).toBe("kein passender Bezug (Alter fehlt)");
    const unklar = await ingestPoolLead({ productKey: product, via: "test", fields: katze({ jahr: String(new Date().getFullYear() - 5) }) });
    expect(unklar.status).toBe("parked");
    expect(unklar.reason).toContain("Alter unklar");
    expect(await prisma.lead.count({ where: { subscriptionId: subMarco } })).toBe(2);
  });

  it("nach der Bestellung kommt der kostenlose Lead (ohne Umsatz), danach ist Schluss; Tagesdeckel greift", async () => {
    const frei = await ingestPoolLead({ productKey: product, via: "test", fields: katze(JUNG) });
    expect(frei.status).toBe("delivered");
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: frei.leadId! }, include: { revenues: true } });
    expect(l).toMatchObject({ freiLead: true, orderId: null, subscriptionId: subMarco });
    expect(l.revenues).toHaveLength(0);
    const voll = await ingestPoolLead({ productKey: product, via: "test", fields: katze(JUNG) });
    expect(voll.status).toBe("parked");
    // Tagesdeckel: mit 3 Lieferungen heute und Deckel 3 kein Kontingent, auch wenn noch Freileads offen wären
    const sub = await prisma.leadSubscription.update({ where: { id: subMarco }, data: { tagesLimit: 3, freiLeads: 5 } });
    expect(await quotaFor(sub)).toBeNull();
    const ohneDeckel = await prisma.leadSubscription.update({ where: { id: subMarco }, data: { tagesLimit: null } });
    expect(await quotaFor(ohneDeckel)).toMatchObject({ frei: true });
    await prisma.leadSubscription.update({ where: { id: subMarco }, data: { tagesLimit: 20, freiLeads: 1 } });
  });

  it("Reklamation per Webhook: Prüfung statt automatischem Ersatz, einmalig; anerkannt → ein Ersatzlead", async () => {
    const { webhookEingang } = await import("@/lib/ppl/pipedrive");
    const key = pd.webhooks[0].subscription_url.split("/").pop()!;
    const lief = await prisma.pipedriveLieferung.findUniqueOrThrow({ where: { leadId: ersterLead } });
    // andere Stufe: nichts
    expect(await webhookEingang(key, { current: { id: lief.dealId, stage_id: STAGE_NEU } })).toMatchObject({ result: "andere Stufe" });
    // falscher Schlüssel
    expect(await webhookEingang("x".repeat(32), { current: { id: lief.dealId, stage_id: STAGE_REK } })).toMatchObject({ status: 404 });
    // Webhook behauptet Reklamation, Deal steht laut API aber noch in „Neuer Tierlead“
    expect(await webhookEingang(key, { current: { id: lief.dealId, stage_id: STAGE_REK } })).toMatchObject({ result: "andere Stufe" });
    pd.deals.find((d) => d.id === lief.dealId)!.stage_id = STAGE_REK;
    expect(await webhookEingang(key, { current: { id: lief.dealId, stage_id: STAGE_REK }, previous: { stage_id: STAGE_NEU } })).toMatchObject({ result: "reklamiert" });
    expect(await webhookEingang(key, { current: { id: lief.dealId, stage_id: STAGE_REK } })).toMatchObject({ result: "schon erfasst" });
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id: ersterLead } });
    expect(lead).toMatchObject({ stornoState: "review", stornoReason: "Reklamation in Pipedrive", ersatzGeschuldet: false });
    // Admin erkennt an → ein Ersatzlead, kostenlos, zählt nicht gegen die Bestellung
    expect(await decideStorno(ersterLead, true)).toBe(true);
    // Die Nachlieferung verteilt sofort den wartenden jungen Lead aus dem vorigen Test als Ersatz
    const e = await prisma.lead.findFirstOrThrow({ where: { ersatzFuerId: ersterLead }, include: { revenues: true } });
    expect(e).toMatchObject({ ersatzFuerId: ersterLead, orderId: null, freiLead: false });
    expect(e.revenues).toHaveLength(0);
    // Danach ist nichts mehr offen
    expect((await ingestPoolLead({ productKey: product, via: "test", fields: katze(JUNG) })).status).toBe("parked");
    // Bestellung zählt weiter 2 bezahlte Leads
    const order = await prisma.leadOrder.findFirstOrThrow({ where: { subscriptionId: subMarco } });
    expect(await prisma.lead.count({ where: { orderId: order.id } })).toBe(2);
    expect(await prisma.pipedriveLieferung.findUniqueOrThrow({ where: { leadId: e.id } })).toMatchObject({ status: "ok" });
  });

  it("Reklamation per Abgleich (Netz), einmalig", async () => {
    const { abgleichReklamationen } = await import("@/lib/ppl/pipedrive");
    const zweiter = await prisma.pipedriveLieferung.findFirstOrThrow({ where: { customerId: marco, reklamiertAt: null, lead: { orderId: { not: null } } } });
    pd.deals.find((d) => d.id === zweiter.dealId)!.stage_id = STAGE_REK;
    expect(await abgleichReklamationen()).toMatchObject({ reklamiert: 1 });
    expect(await abgleichReklamationen()).toMatchObject({ reklamiert: 0 });
    expect(await prisma.lead.findUniqueOrThrow({ where: { id: zweiter.leadId } })).toMatchObject({ stornoState: "review" });
    expect((await prisma.pipedriveVerbindung.findUniqueOrThrow({ where: { customerId: marco } })).abgleichAt).not.toBeNull();
  });

  it("Meta-Formular im PPL-Pool: Einwilligung als Nachweis, ohne „WhatsApp“ im Text kein WhatsApp beim Käufer", async () => {
    const { CONSENT_VERSION_KNOPF } = await import("@/lib/einwilligung-leadformular");
    const { ingestLead } = await import("@/lib/lead-intake");
    const formId = `9${run}${Date.now() % 1e6}`;
    const text = "Ich willige ein, dass ein spezialisierter Katzenversicherungs-Experte mich kontaktieren und mir meine persönlichen Angebote zeigen darf. Dafür dürfen meine Angaben an den Berater weitergegeben werden. (Jederzeit widerrufbar.)";
    await prisma.leadSource.create({ data: { formId, customerId: cl, productKey: product, pplPool: true, consentVersion: CONSENT_VERSION_KNOPF, consentText: text, questionLabels: { geburtsjahr_katze: "Geburtsjahr (Tier)" } } });
    const k = katze(null);
    const res = await ingestLead(
      { externalId: `lg-${run}`, formId, pageId: null, createdAt: new Date().toISOString(), campaignName: null, adName: null, fields: { full_name: `${k.vorname} ${k.nachname}`, phone_number: k.telefon, email: k.email, geburtsjahr_katze: "2017" } },
      "meta",
    );
    expect(res.status).toBe("ppl");
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id: res.leadId! } });
    expect(lead).toMatchObject({ customerId: cl, subscriptionId: subCl, waConsent: "nein" });
    expect((lead.consentData as { text?: string }).text).toBe(text);
    // Gleiche Meta-Lead-ID nochmal: keine Dublette im Pool
    const nochmal = await ingestLead({ externalId: `lg-${run}`, formId, pageId: null, createdAt: new Date().toISOString(), campaignName: null, adName: null, fields: { full_name: "X", phone_number: k.telefon } }, "meta");
    expect(nochmal.status).toBe("ppl");
    expect(await prisma.poolLead.count({ where: { externalId: `meta:lg-${run}` } })).toBe(1);
  });

  it("Trennen löscht Token und Webhook", async () => {
    const { trennen } = await import("@/lib/ppl/pipedrive");
    await trennen(marco, { id: "u" });
    expect(await prisma.pipedriveVerbindung.count({ where: { customerId: marco } })).toBe(0);
    expect(pd.calls).toContain("DELETE /webhooks/:id");
  });
});
