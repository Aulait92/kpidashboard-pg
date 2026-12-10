// Pay-per-Lead ins Pipedrive des Käufers (Ole, 01.12.2026; Plan docs/plaene/2026-12-01-ppl-pipedrive.md).
//
// Zugang: Der Käufer gibt seinen API-Token im Kundenbereich ein (Leads bestellen › Pipedrive), gespeichert nur mit
// encryptSecret (PipedriveVerbindung). Beim Verbinden ermitteln wir per API die Pipeline (Name beginnt mit
// pipelinePrefix, Gedankenstriche zählen wie Bindestriche) und die Stufen „Neuer Tierlead“ und „Reklamation“ und legen
// einen Webhook „deal updated“ an (Schlüssel im Pfad, bei uns nur als SHA-256).
//
// Lieferung (delivery = "pipedrive"): Person per Telefon, sonst E-Mail finden, sonst anlegen; Deal „TKV Katze - Vorname
// Nachname - Telefon - E-Mail“ in der Stufe „Neuer Tierlead“; Formularangaben, Alter und Einwilligung als Notiz am Deal.
// Idempotent je Lead (PipedriveLieferung): jeder Schritt wird gespeichert, ein erneuter Versuch sucht Deal und Notiz,
// bevor er sie anlegt. Fehler wiederholt der zentrale Cron (pipedriveCron) mit wachsendem Abstand; ab dem 3. Fehlversuch
// einmal Push an die Admins, nach MAX_VERSUCHE Schluss (Admin: erneut senden).
//
// Reklamation: Deal in der Stufe „Reklamation“ → Lead geht in die bestehende Storno-Prüfung (stornoState „review“),
// der Admin entscheidet (lib/ppl/storno.ts decideStorno; anerkannt mit Nachlieferung = ein Ersatzlead). Zwei Wege:
// Webhook (schnell; Inhalt wird nicht geglaubt, wir lesen den Deal nach) und stündlicher Abgleich als Netz.

import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "@/lib/encryption";
import { sendToAdmins } from "@/lib/push";
import { audit, type AuditActor } from "@/lib/audit";
import { isContactLabel } from "@/lib/ppl/lead-mail";
import { alterText, tierAlter } from "@/lib/ppl/tieralter";
import { formatPhone } from "@/lib/format";

export const PIPEDRIVE_API = "https://api.pipedrive.com/v1";
export const MAX_VERSUCHE = 8;
/** Abstand bis zum nächsten Versuch je Anzahl Fehlversuche (Minuten) */
const ABSTAND_MIN = [2, 5, 15, 30, 60, 120, 240, 480];
const SPERRE_MS = 10 * 60_000;
export const REKLAMATION_GRUND = "Reklamation in Pipedrive";

type Json = Record<string, unknown>;
type Antwort<T> = { ok: true; data: T; more?: { next_start?: number | null; more_items_in_collection?: boolean } } | { ok: false; status: number; error: string };

export class PipedriveFehler extends Error {}

// ─── API ───────────────────────────────────────────────────────────────────

/** Ein Aufruf der Pipedrive-API v1 (Token als api_token; Fehlertext ohne Token). Wirft nicht. */
export async function pd<T = unknown>(token: string, method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: Json): Promise<Antwort<T>> {
  const url = new URL(`${PIPEDRIVE_API}${path}`);
  url.searchParams.set("api_token", token);
  try {
    const res = await fetch(url, {
      method,
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(20_000),
    });
    const json = (await res.json().catch(() => null)) as { success?: boolean; data?: T; error?: string; additional_data?: { pagination?: { next_start?: number; more_items_in_collection?: boolean } } } | null;
    if (!res.ok || json?.success === false) {
      const msg = res.status === 401 ? "Token ungültig oder abgelaufen" : res.status === 403 ? "Keine Berechtigung" : res.status === 429 ? "zu viele Anfragen" : json?.error || `HTTP ${res.status}`;
      return { ok: false, status: res.status, error: `Pipedrive: ${String(msg).slice(0, 200)}` };
    }
    return { ok: true, data: (json?.data ?? null) as T, more: json?.additional_data?.pagination };
  } catch (err) {
    return { ok: false, status: 0, error: `Pipedrive nicht erreichbar: ${err instanceof Error ? err.message.slice(0, 120) : "Fehler"}` };
  }
}

const muss = <T>(r: Antwort<T>): T => {
  if (!r.ok) throw new PipedriveFehler(r.error);
  return r.data;
};

/** Namen vergleichen: klein, Gedankenstriche wie Bindestriche, Leerraum zusammengefasst. */
export function normName(s: string | null | undefined): string {
  return (s ?? "").toLowerCase().replace(/[‐-―]/g, "-").replace(/\s+/g, " ").trim();
}

export type Ziel = { pipelineId: number; pipelineName: string; stageNeuId: number; stageReklamationId: number | null };

/** Pipeline (Name beginnt mit prefix) und Stufen per API ermitteln. Wirft PipedriveFehler mit klarem Text. */
export async function ermittleZiel(token: string, cfg: { pipelinePrefix: string; stageNeuName: string; stageReklamationName: string }): Promise<Ziel> {
  const pipelines = muss(await pd<{ id: number; name: string; active?: boolean }[]>(token, "GET", "/pipelines")) ?? [];
  const prefix = normName(cfg.pipelinePrefix);
  const treffer = pipelines.filter((p) => normName(p.name).startsWith(prefix) && p.active !== false);
  if (!treffer.length) throw new PipedriveFehler(`Pipeline „${cfg.pipelinePrefix}…“ nicht gefunden`);
  if (treffer.length > 1) throw new PipedriveFehler(`Mehrere Pipelines beginnen mit „${cfg.pipelinePrefix}“: ${treffer.map((p) => p.name).join(", ")}`);
  const pipeline = treffer[0];
  const stages = muss(await pd<{ id: number; name: string; pipeline_id: number }[]>(token, "GET", `/stages?pipeline_id=${pipeline.id}`)) ?? [];
  const stufe = (name: string) => stages.find((s) => s.pipeline_id === pipeline.id && normName(s.name) === normName(name)) ?? null;
  const neu = stufe(cfg.stageNeuName);
  if (!neu) throw new PipedriveFehler(`Stufe „${cfg.stageNeuName}“ in „${pipeline.name}“ nicht gefunden`);
  return { pipelineId: pipeline.id, pipelineName: pipeline.name, stageNeuId: neu.id, stageReklamationId: stufe(cfg.stageReklamationName)?.id ?? null };
}

// ─── Verbindung ────────────────────────────────────────────────────────────

export const webhookKeyHash = (key: string) => createHash("sha256").update(key).digest("hex");

export type VerbindenErgebnis = { ok: true; hinweis?: string } | { ok: false; error: string };

/** Webhook-Adresse in unserer App (Schlüssel im Pfad). */
export function webhookUrl(appUrl: string, key: string) {
  return `${appUrl.replace(/\/$/, "")}/api/ppl/pipedrive/${key}`;
}

/** Webhook „deal updated“ in Pipedrive anlegen (alter wird gelöscht). null = nicht möglich (Abgleich reicht dann). */
async function webhookAnlegen(token: string, alteId: number | null): Promise<{ id: number; hash: string } | null> {
  if (alteId) await pd(token, "DELETE", `/webhooks/${alteId}`);
  let appUrl: string;
  try {
    const { getAppUrl } = await import("@/lib/email");
    appUrl = getAppUrl();
  } catch {
    return null;
  }
  if (!/^https:\/\//.test(appUrl)) return null;
  const key = randomBytes(24).toString("base64url");
  const r = await pd<{ id: number }>(token, "POST", "/webhooks", { subscription_url: webhookUrl(appUrl, key), event_action: "updated", event_object: "deal", version: "1.0" });
  return r.ok && r.data?.id ? { id: r.data.id, hash: webhookKeyHash(key) } : null;
}

/** Token prüfen, Pipeline/Stufen ermitteln, Webhook anlegen, speichern. Token wird nie zurückgegeben. */
export async function verbinden(customerId: string, tokenRoh: string, actor: AuditActor): Promise<VerbindenErgebnis> {
  const token = tokenRoh.trim();
  if (!/^[A-Za-z0-9]{20,80}$/.test(token)) return { ok: false, error: "Das sieht nicht wie ein Pipedrive-API-Token aus. Sie finden ihn in Pipedrive unter Persönliche Einstellungen › API." };
  const alt = await prisma.pipedriveVerbindung.findUnique({ where: { customerId } });
  const cfg = { pipelinePrefix: alt?.pipelinePrefix ?? "Tierleads - Alli", stageNeuName: alt?.stageNeuName ?? "Neuer Tierlead", stageReklamationName: alt?.stageReklamationName ?? "Reklamation" };
  const me = await pd<{ company_domain?: string }>(token, "GET", "/users/me");
  if (!me.ok) return { ok: false, error: me.status === 401 ? "Der Token passt nicht. Bitte in Pipedrive neu kopieren." : me.error };
  let ziel: Ziel;
  try {
    ziel = await ermittleZiel(token, cfg);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  // Alter Webhook gehört zum alten Token; mit dem neuen löschen geht nur im selben Konto, Fehler egal
  const hook = await webhookAnlegen(token, alt?.webhookId ?? null);
  const data = {
    tokenEnc: encryptSecret(token),
    domain: me.data?.company_domain ?? null,
    ...ziel,
    webhookId: hook?.id ?? null,
    webhookKeyHash: hook?.hash ?? null,
    status: "verbunden",
    fehler: null,
    getestetAt: new Date(),
    verbundenVon: actor.email ?? actor.id ?? null,
  };
  await prisma.pipedriveVerbindung.upsert({ where: { customerId }, create: { customerId, ...cfg, ...data }, update: data });
  await audit("ppl.pipedrive.verbunden", { entity: "Customer", entityId: customerId, customerId, actor, details: { pipeline: ziel.pipelineName, webhook: !!hook, reklamationsstufe: !!ziel.stageReklamationId } });
  // Leads, die mangels Verbindung warten, jetzt verteilen
  await import("@/lib/ppl/engine").then((m) => m.redistributeParked()).catch(() => {});
  const hinweis = !ziel.stageReklamationId
    ? "Verbunden. Eine Stufe „Reklamation“ fehlt noch in der Pipeline."
    : !hook
      ? "Verbunden. Reklamationen gleichen wir stündlich ab."
      : undefined;
  return { ok: true, ...(hinweis ? { hinweis } : {}) };
}

/** Gespeicherte Verbindung prüfen (Test-Knopf, Admin). Aktualisiert IDs und Stand. */
export async function testen(customerId: string): Promise<VerbindenErgebnis> {
  const v = await prisma.pipedriveVerbindung.findUnique({ where: { customerId } });
  if (!v) return { ok: false, error: "Noch nicht verbunden." };
  try {
    const ziel = await ermittleZiel(decryptSecret(v.tokenEnc), v);
    await prisma.pipedriveVerbindung.update({ where: { id: v.id }, data: { ...ziel, status: "verbunden", fehler: null, getestetAt: new Date() } });
    return { ok: true, ...(ziel.stageReklamationId ? {} : { hinweis: "Eine Stufe „Reklamation“ fehlt noch in der Pipeline." }) };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await prisma.pipedriveVerbindung.update({ where: { id: v.id }, data: { status: "fehler", fehler: error, getestetAt: new Date() } });
    return { ok: false, error };
  }
}

/** Verbindung trennen: Webhook in Pipedrive löschen (wenn möglich), Token löschen. */
export async function trennen(customerId: string, actor: AuditActor): Promise<void> {
  const v = await prisma.pipedriveVerbindung.findUnique({ where: { customerId } });
  if (!v) return;
  if (v.webhookId) await pd(decryptSecret(v.tokenEnc), "DELETE", `/webhooks/${v.webhookId}`).catch(() => null);
  await prisma.pipedriveVerbindung.delete({ where: { id: v.id } }).catch(() => {});
  await audit("ppl.pipedrive.getrennt", { entity: "Customer", entityId: customerId, customerId, actor });
}

// ─── Inhalt ────────────────────────────────────────────────────────────────

type Answer = { label: string; value: string };

/** „TKV Katze“, „TKV Hund“, „TKV Pferd“, sonst das Produkt. */
export function produktKurz(product: string | null | undefined): string {
  const p = (product ?? "").toLowerCase();
  if (/katze|kater/.test(p)) return "TKV Katze";
  if (/hund/.test(p)) return "TKV Hund";
  if (/pferd/.test(p)) return "TKV Pferd";
  return product?.trim() || "Lead";
}

/** Deal-Titel nach Marcos Schema „TKV Katze - Vorname Nachname - Telefon - E-Mail“ (einfache Bindestriche). */
export function dealTitel(l: { product: string | null; name: string | null; phone: string | null; email: string | null }): string {
  const tel = l.phone ? formatPhone(l.phone) : null;
  return [produktKurz(l.product), l.name?.trim() || null, tel, l.email?.trim() || null].filter(Boolean).join(" - ").slice(0, 255);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const leadMarker = (leadId: string) => `Lead-ID: ${leadId}`;

/** Notiz am Deal: Formularangaben (Tierdaten, Gesundheit), Alter, Einwilligung, Lead-ID als Marke. */
export function notizHtml(l: { id: string; answers: Answer[]; consent: { text: string; at: string } | null; deliveredAt: Date | null }, now = new Date()): string {
  const answers = l.answers.filter((a) => a?.label && a?.value && !isContactLabel(a.label));
  const alter = tierAlter(Object.fromEntries(answers.map((a) => [a.label, a.value])), l.deliveredAt ?? now);
  const zeilen = [
    "<b>Angaben aus dem Formular</b>",
    ...answers.map((a) => `${esc(a.label)}: ${esc(a.value)}`),
    ...(alter ? [`Alter (berechnet): ${esc(alterText(alter))}`] : []),
    ...(l.consent ? ["", "<b>Einwilligung</b>", `${esc(new Date(l.consent.at).toLocaleString("de-DE", { timeZone: "Europe/Berlin" }))}: „${esc(l.consent.text)}“`] : []),
    "",
    `Geliefert von performancegrowth · ${leadMarker(l.id)}`,
  ];
  return zeilen.join("<br>");
}

// ─── Lieferung ─────────────────────────────────────────────────────────────

export type LieferErgebnis = { ok: true; dealId: number } | { ok: false; error: string; aufgegeben?: boolean };

type Person = { id: number; name?: string };

async function personFinden(token: string, phone: string | null, email: string | null): Promise<number | null> {
  const suche = async (term: string, field: "phone" | "email") => {
    const r = muss(await pd<{ items?: { item: Person }[] }>(token, "GET", `/persons/search?term=${encodeURIComponent(term)}&fields=${field}&exact_match=true&limit=5`));
    return r?.items?.[0]?.item?.id ?? null;
  };
  if (phone) {
    // Pipedrive speichert Nummern so, wie sie eingegeben wurden: international und national versuchen
    const digits = phone.replace(/\D/g, "");
    const formen = [`+${digits}`, digits, digits.startsWith("49") ? `0${digits.slice(2)}` : null].filter(Boolean) as string[];
    for (const f of formen) {
      const id = await suche(f, "phone");
      if (id) return id;
    }
  }
  if (email) return suche(email, "email");
  return null;
}

/** Lead in Pipedrive zustellen bzw. fortsetzen. Wirft nicht. */
export async function liefereAnPipedrive(leadId: string, now = new Date()): Promise<LieferErgebnis> {
  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    select: { id: true, customerId: true, source: true, name: true, phone: true, email: true, formData: true, consentData: true, deliveredAt: true, isTest: true },
  });
  if (!lead) return { ok: false, error: "Lead nicht gefunden" };
  const row = await prisma.pipedriveLieferung.upsert({ where: { leadId }, create: { leadId, customerId: lead.customerId }, update: {} });
  if (row.status === "ok" && row.dealId) return { ok: true, dealId: row.dealId };
  // Sperre gegen parallele Läufe (Cron und Erstzustellung); hängende Sperren nach SPERRE_MS übernehmen
  const claimed = await prisma.pipedriveLieferung.updateMany({
    where: { id: row.id, OR: [{ status: { in: ["offen", "fehler", "aufgegeben"] } }, { status: "laeuft", laeuftSeit: { lt: new Date(now.getTime() - SPERRE_MS) } }] },
    data: { status: "laeuft", laeuftSeit: now },
  });
  if (!claimed.count) return { ok: false, error: "läuft gerade" };
  let schritt = { personId: row.personId, dealId: row.dealId, noteId: row.noteId };
  try {
    const v = await prisma.pipedriveVerbindung.findUnique({ where: { customerId: lead.customerId } });
    if (!v || !v.pipelineId || !v.stageNeuId) throw new PipedriveFehler("Pipedrive ist nicht verbunden");
    const token = decryptSecret(v.tokenEnc);
    const answers = (Array.isArray(lead.formData) ? (lead.formData as Answer[]) : []).filter((a) => a?.label && a?.value);
    const phone = lead.phone ? `+${lead.phone.replace(/^\+/, "")}` : null;
    const titel = dealTitel({ product: lead.source, name: lead.name, phone: lead.phone, email: lead.email });

    if (!schritt.personId) {
      const gefunden = await personFinden(token, phone, lead.email);
      const personId =
        gefunden ??
        muss(
          await pd<Person>(token, "POST", "/persons", {
            name: lead.name?.trim() || lead.email || phone || "Interessent",
            ...(phone ? { phone: [{ value: phone, primary: true, label: "mobile" }] } : {}),
            ...(lead.email ? { email: [{ value: lead.email, primary: true, label: "work" }] } : {}),
          }),
        ).id;
      schritt = { ...schritt, personId };
      await prisma.pipedriveLieferung.update({ where: { id: row.id }, data: { personId } });
    }

    if (!schritt.dealId) {
      // Erneuter Versuch: Deal mit gleichem Titel an der Person schon da (Antwort ging verloren)? Dann übernehmen.
      const deals = muss(await pd<{ id: number; title: string; pipeline_id?: number }[]>(token, "GET", `/persons/${schritt.personId}/deals?status=all_not_deleted&limit=100`)) ?? [];
      const da = deals.find((d) => d.title === titel && (d.pipeline_id == null || d.pipeline_id === v.pipelineId));
      const dealId = da?.id ?? muss(await pd<{ id: number }>(token, "POST", "/deals", { title: titel, person_id: schritt.personId, pipeline_id: v.pipelineId, stage_id: v.stageNeuId })).id;
      schritt = { ...schritt, dealId };
      await prisma.pipedriveLieferung.update({ where: { id: row.id }, data: { dealId } });
    }

    if (!schritt.noteId) {
      const notes = muss(await pd<{ id: number; content: string }[]>(token, "GET", `/notes?deal_id=${schritt.dealId}&limit=100`)) ?? [];
      const da = notes.find((n) => n.content?.includes(leadMarker(lead.id)));
      const consentRaw = lead.consentData as { text?: string; at?: string } | null;
      const consent = consentRaw?.text && consentRaw.at ? { text: consentRaw.text, at: consentRaw.at } : null;
      const noteId = da?.id ?? muss(await pd<{ id: number }>(token, "POST", "/notes", { deal_id: schritt.dealId, content: notizHtml({ id: lead.id, answers, consent, deliveredAt: lead.deliveredAt }, now) })).id;
      schritt = { ...schritt, noteId };
      await prisma.pipedriveLieferung.update({ where: { id: row.id }, data: { noteId } });
    }

    await prisma.pipedriveLieferung.update({ where: { id: row.id }, data: { status: "ok", fehler: null, laeuftSeit: null, naechsterVersuch: null } });
    return { ok: true, dealId: schritt.dealId! };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    const versuche = row.versuche + 1;
    const aufgegeben = versuche >= MAX_VERSUCHE;
    await prisma.pipedriveLieferung.update({
      where: { id: row.id },
      data: {
        status: aufgegeben ? "aufgegeben" : "fehler",
        fehler: error.slice(0, 500),
        versuche,
        laeuftSeit: null,
        naechsterVersuch: aufgegeben ? null : new Date(now.getTime() + ABSTAND_MIN[Math.min(versuche - 1, ABSTAND_MIN.length - 1)] * 60_000),
      },
    });
    // Dauerfehler: einmal je Lieferung an die Admins (ab dem 3. Fehlversuch)
    if (versuche >= 3 && !row.gemeldetAt) {
      const r = await prisma.pipedriveLieferung.updateMany({ where: { id: row.id, gemeldetAt: null }, data: { gemeldetAt: now } });
      if (r.count) {
        await sendToAdmins({
          title: "⚠️ Pipedrive-Lieferung klappt nicht",
          body: `${error}. ${aufgegeben ? "Keine weiteren Versuche." : "Wird weiter wiederholt."} Lead ist gespeichert.`,
          url: "/admin/neu/leads/ppl",
          tag: `ppl-pipedrive:${lead.customerId}`,
        }).catch(() => {});
      }
    }
    return { ok: false, error, ...(aufgegeben ? { aufgegeben: true } : {}) };
  }
}

/** Fällige Wiederholungen (Cron). */
export async function wiederholePipedrive(now = new Date()): Promise<{ versucht: number; ok: number }> {
  const faellig = await prisma.pipedriveLieferung.findMany({
    where: {
      OR: [
        { status: "fehler", OR: [{ naechsterVersuch: null }, { naechsterVersuch: { lte: now } }] },
        // Frisch angelegte offene Lieferungen gehören noch der Erstzustellung
        { status: "offen", createdAt: { lt: new Date(now.getTime() - 60_000) } },
        { status: "laeuft", laeuftSeit: { lt: new Date(now.getTime() - SPERRE_MS) } },
      ],
      // Bezug auf einen anderen Lieferweg umgestellt (Ole, 10.12.2026): nicht mehr an Pipedrive wiederholen
      lead: { subscription: { delivery: "pipedrive" } },
    },
    orderBy: { createdAt: "asc" },
    select: { leadId: true },
    take: 25,
  });
  let ok = 0;
  for (const f of faellig) if ((await liefereAnPipedrive(f.leadId, now)).ok) ok++;
  return { versucht: faellig.length, ok };
}

/** Admin: fehlgeschlagene bzw. aufgegebene Lieferungen eines Kunden sofort neu versuchen. */
export async function erneutSenden(customerId: string, now = new Date()): Promise<number> {
  const r = await prisma.pipedriveLieferung.updateMany({
    where: { customerId, status: { in: ["fehler", "aufgegeben"] } },
    data: { status: "fehler", versuche: 0, naechsterVersuch: now, gemeldetAt: null },
  });
  await wiederholePipedrive(now);
  return r.count;
}

// ─── Reklamation ───────────────────────────────────────────────────────────

/**
 * Deal steht in der Stufe „Reklamation“: Lead als Reklamation zur Prüfung anlegen (einmal; nie, wenn schon ein
 * Storno-Stand da ist). Kein automatischer Ersatz: der Admin entscheidet (lib/ppl/storno.ts decideStorno).
 */
export async function reklamiere(lieferungId: string, now = new Date(), via: "webhook" | "abgleich" = "abgleich"): Promise<boolean> {
  const l = await prisma.pipedriveLieferung.findUnique({ where: { id: lieferungId }, select: { id: true, leadId: true, dealId: true, customerId: true, reklamiertAt: true } });
  if (!l || l.reklamiertAt) return false;
  const claimed = await prisma.pipedriveLieferung.updateMany({ where: { id: l.id, reklamiertAt: null }, data: { reklamiertAt: now } });
  if (!claimed.count) return false;
  const r = await prisma.lead.updateMany({
    where: { id: l.leadId, stornoState: null, subscriptionId: { not: null } },
    data: { stornoState: "review", stornoReason: REKLAMATION_GRUND, stornoNote: `Deal ${l.dealId} in der Stufe „Reklamation“ (${via === "webhook" ? "Webhook" : "Abgleich"})`, stornoRequestedAt: now },
  });
  if (!r.count) return false;
  await audit("lead.storno", { entity: "Lead", entityId: l.leadId, customerId: l.customerId, details: { reason: REKLAMATION_GRUND, pipedrive: { dealId: l.dealId, via }, pruefung: true } });
  const lead = await prisma.lead.findUnique({ where: { id: l.leadId }, select: { subscription: { select: { label: true, productKey: true } } } });
  await sendToAdmins({
    title: "Reklamation aus Pipedrive prüfen",
    body: `${lead?.subscription?.label ?? lead?.subscription?.productKey ?? "Pay-per-Lead"}: Deal ${l.dealId} steht in „Reklamation“. Bitte anerkennen oder ablehnen.`,
    url: "/admin/neu/leads/ppl",
    tag: `ppl-pipedrive-reklamation:${l.leadId}`,
  }).catch(() => {});
  return true;
}

/** Webhook: Deal nachlesen (Inhalt nicht glauben) und bei Stufe „Reklamation“ reklamieren. */
export async function webhookEingang(key: string, body: unknown, now = new Date()): Promise<{ status: number; result: string }> {
  if (!key || key.length < 20) return { status: 404, result: "unbekannt" };
  const v = await prisma.pipedriveVerbindung.findUnique({ where: { webhookKeyHash: webhookKeyHash(key) } });
  if (!v) return { status: 404, result: "unbekannt" };
  const b = (body ?? {}) as { current?: { id?: unknown; stage_id?: unknown }; data?: { id?: unknown; stage_id?: unknown }; meta?: { id?: unknown; entity_id?: unknown; object?: string; entity?: string } };
  const cur = b.current ?? b.data ?? null;
  const dealId = Number(cur?.id ?? b.meta?.entity_id ?? b.meta?.id);
  if (!Number.isInteger(dealId) || dealId <= 0) return { status: 200, result: "ohne Deal" };
  if (!v.stageReklamationId) return { status: 200, result: "keine Reklamationsstufe" };
  // Schnellfilter: meldet der Webhook eine andere Stufe, nichts nachlesen
  if (cur?.stage_id != null && Number(cur.stage_id) !== v.stageReklamationId) return { status: 200, result: "andere Stufe" };
  const l = await prisma.pipedriveLieferung.findFirst({ where: { customerId: v.customerId, dealId }, select: { id: true, reklamiertAt: true } });
  if (!l || l.reklamiertAt) return { status: 200, result: l ? "schon erfasst" : "nicht von uns" };
  const deal = await pd<{ id: number; stage_id: number; pipeline_id: number }>(decryptSecret(v.tokenEnc), "GET", `/deals/${dealId}`);
  if (!deal.ok) return { status: 200, result: "Deal nicht lesbar" };
  if (deal.data?.stage_id !== v.stageReklamationId) return { status: 200, result: "andere Stufe" };
  return { status: 200, result: (await reklamiere(l.id, now, "webhook")) ? "reklamiert" : "schon erfasst" };
}

/** Abgleich je Verbindung: alle Deals der Stufe „Reklamation“ lesen und mit unseren Deals abgleichen. */
export async function abgleichReklamationen(now = new Date()): Promise<{ verbindungen: number; reklamiert: number }> {
  const vs = await prisma.pipedriveVerbindung.findMany({ where: { stageReklamationId: { not: null }, status: "verbunden" } });
  let reklamiert = 0;
  for (const v of vs) {
    const token = decryptSecret(v.tokenEnc);
    const ids: number[] = [];
    let start = 0;
    for (let seite = 0; seite < 20; seite++) {
      const r = await pd<{ id: number }[]>(token, "GET", `/deals?stage_id=${v.stageReklamationId}&status=all_not_deleted&limit=500&start=${start}`);
      if (!r.ok) {
        await prisma.pipedriveVerbindung.update({ where: { id: v.id }, data: { fehler: r.error } });
        break;
      }
      ids.push(...(r.data ?? []).map((d) => d.id));
      if (!r.more?.more_items_in_collection || r.more.next_start == null) break;
      start = r.more.next_start;
    }
    if (ids.length) {
      const offen = await prisma.pipedriveLieferung.findMany({ where: { customerId: v.customerId, dealId: { in: ids }, reklamiertAt: null }, select: { id: true } });
      for (const l of offen) if (await reklamiere(l.id, now, "abgleich")) reklamiert++;
    }
    await prisma.pipedriveVerbindung.update({ where: { id: v.id }, data: { abgleichAt: now } });
  }
  return { verbindungen: vs.length, reklamiert };
}

/** Zentraler Cron (alle 5 Minuten): Wiederholungen; einmal je Stunde Abgleich der Reklamationen. */
export async function pipedriveCron(now = new Date()) {
  const wiederholt = await wiederholePipedrive(now);
  const abgleich = now.getUTCMinutes() < 5 ? await abgleichReklamationen(now) : null;
  return { wiederholt, abgleich };
}
