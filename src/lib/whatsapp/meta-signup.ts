// WhatsApp verbinden über das Meta-Fenster (Meta Embedded Signup v4, Partner-Hosted über 360dialog).
//
// Ablauf (docs.360dialog.com/partner/onboarding/partner-hosted-embedded-signup, Stand 19.12.2026):
//  1. Browser: Facebook-SDK, FB.login({ config_id, response_type: "code", override_default_response_type: true,
//     extras: { setup: {} } }) öffnet das Meta-Fenster. v4: keine version/sessionInfoVersion in extras.
//     Nummer aus der WhatsApp Business App: featureType "whatsapp_business_app_onboarding".
//  2. Meta schickt ein message-Event WA_EMBEDDED_SIGNUP (waba_id, phone_number_id, business_id bzw. CANCEL) und
//     im Callback einen Code (30 Sekunden gültig). Beides geht sofort an den Server (Server-Action).
//  3. Server: Code gegen Business-Token tauschen und per debug_token prüfen, dass die WABA wirklich mit unserer App
//     geteilt wurde (nur mit META_WA_APP_SECRET; ohne Secret vertrauen wir den IDs aus dem Fenster, 360dialog prüft
//     die Freigabe ohnehin). Der Token wird nicht gespeichert.
//  4. 360dialog-Kunden sicherstellen (Partner-API, ohne E-Mail an den Kunden) und die Nummer übergeben:
//     POST /account_sharing/numbers { solution_id, waba_external_id, client_id, channel_external_id, is_partner_hosted_es }.
//     Registrierung der Nummer, Webhook der WABA und Kreditlinie übernimmt 360dialog.
//  5. Channel per waba_external_id suchen, API-Key holen, Webhook setzen (wie bisher, self-connect.ts finishChannel).
//     Ist der Channel noch nicht da, ordnen Partner-Webhook (channel_created/channel_running) und WhatsApp-Cron ihn
//     später über die WABA-ID bzw. partner_payload zu (dialog360-match.ts autoMatchChannels).
//
// Umgebungsvariablen (alle nötig, sonst bleibt alles beim Einladungs-Weg):
//   META_WA_APP_ID        App-ID der Meta-App „performancegrowth Messaging“
//   META_WA_ES_CONFIG_ID  Konfigurations-ID (Facebook Login for Business → Konfigurationen, Embedded Signup)
//   META_WA_SOLUTION_ID   Solution-ID der Multi-Partner-Lösung mit 360dialog
// Optional: META_WA_APP_SECRET (Code-Tausch und Prüfung der WABA), META_WA_GRAPH_VERSION (Standard v25.0).

import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { reportError } from "@/lib/monitoring";
import {
  createPartnerClient,
  listPartnerChannels,
  partnerConfig,
  submitPartnerHostedNumber,
  type PartnerChannel,
  type PartnerConfig,
  type SubmitNumberResult,
  type CreateClientResult,
} from "@/lib/whatsapp/dialog360-partner";
import { adminFollowUp, finishChannel, onConnected, type SelfConnectResult } from "@/lib/whatsapp/self-connect";
import type { ConnectPath } from "@/lib/whatsapp/connect-guide";
import {
  istNummerVergeben,
  waehleFlow,
  type MetaFensterConfig,
  type MetaSignupFehler,
  type SessionInfo,
  type WaConnectFlow,
} from "@/lib/whatsapp/meta-signup-shared";

const GRAPH = "https://graph.facebook.com";
const GRAPH_VERSION_DEFAULT = "v25.0";

export type MetaSignupConfig = MetaFensterConfig & { solutionId: string; appSecret: string | null };

/** Vollständige Konfiguration oder null (dann gilt der Einladungs-Weg). Braucht auch den 360dialog-Partner-Zugang. */
export function metaSignupConfig(env: NodeJS.ProcessEnv = process.env, partner: () => boolean = () => partnerConfig() !== null): MetaSignupConfig | null {
  const appId = env.META_WA_APP_ID?.trim();
  const configId = env.META_WA_ES_CONFIG_ID?.trim();
  const solutionId = env.META_WA_SOLUTION_ID?.trim();
  if (!appId || !configId || !solutionId || !/^\d{5,25}$/.test(appId) || !/^\d{5,25}$/.test(configId)) return null;
  if (!partner()) return null;
  const v = env.META_WA_GRAPH_VERSION?.trim();
  return {
    appId,
    configId,
    solutionId,
    appSecret: env.META_WA_APP_SECRET?.trim() || null,
    graphVersion: v && /^v\d{1,3}\.\d$/.test(v) ? v : GRAPH_VERSION_DEFAULT,
  };
}

/** Weg für einen Kunden (Einstellung beim Kunden, sonst globaler Standard). */
export async function flowFuerKunde(customerId: string): Promise<WaConnectFlow> {
  const konfiguriert = metaSignupConfig() !== null;
  if (!konfiguriert) return "einladung";
  const [kunde, settings] = await Promise.all([
    prisma.customer.findUnique({ where: { id: customerId }, select: { waConnectFlow: true } }).catch(() => null),
    prisma.setupSettings.findUnique({ where: { id: "default" }, select: { waConnectFlow: true } }).catch(() => null),
  ]);
  return waehleFlow({ konfiguriert, kunde: kunde?.waConnectFlow, standard: settings?.waConnectFlow });
}

/** Öffentliche IDs für den Knopf, nur wenn für diesen Kunden der Meta-Weg gilt. */
export async function metaFensterFuerKunde(customerId: string): Promise<MetaFensterConfig | null> {
  const cfg = metaSignupConfig();
  if (!cfg || (await flowFuerKunde(customerId)) !== "meta_fenster") return null;
  return { appId: cfg.appId, configId: cfg.configId, graphVersion: cfg.graphVersion };
}

// ─── Graph API (serverseitig) ─────────────────────────────────────────────────────────────

type GraphFehler = { message: string; code: number | null };

async function graphGet<T>(url: URL, headers: Record<string, string> = {}): Promise<{ ok: true; data: T } | { ok: false; error: GraphFehler }> {
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(15_000) });
    const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: number } };
    if (!res.ok || json.error) return { ok: false, error: { message: (json.error?.message ?? `HTTP ${res.status}`).slice(0, 200), code: json.error?.code ?? null } };
    return { ok: true, data: json };
  } catch (err) {
    const timeout = err instanceof Error && /timeout|abort/i.test(err.name + err.message);
    return { ok: false, error: { message: timeout ? "timeout" : err instanceof Error ? err.message.slice(0, 200) : "Netzwerkfehler", code: null } };
  }
}

/** Code aus FB.login gegen den Business-Token tauschen (Code gilt 30 Sekunden). */
export async function exchangeCode(cfg: MetaSignupConfig, code: string): Promise<{ ok: true; token: string } | { ok: false; error: GraphFehler }> {
  if (!cfg.appSecret) return { ok: false, error: { message: "META_WA_APP_SECRET fehlt", code: null } };
  const url = new URL(`${GRAPH}/${cfg.graphVersion}/oauth/access_token`);
  url.searchParams.set("client_id", cfg.appId);
  url.searchParams.set("client_secret", cfg.appSecret);
  url.searchParams.set("code", code);
  const r = await graphGet<{ access_token?: string }>(url);
  if (!r.ok) return r;
  return r.data.access_token ? { ok: true, token: r.data.access_token } : { ok: false, error: { message: "Antwort ohne access_token", code: null } };
}

/** WABAs, die der Kunde mit unserer App geteilt hat (debug_token mit App-Token), neueste zuerst. */
export async function sharedWabaIds(cfg: MetaSignupConfig, token: string): Promise<string[]> {
  if (!cfg.appSecret) return [];
  const url = new URL(`${GRAPH}/${cfg.graphVersion}/debug_token`);
  url.searchParams.set("input_token", token);
  const r = await graphGet<{ data?: { granular_scopes?: Array<{ scope?: string; target_ids?: string[] }> } }>(url, { Authorization: `Bearer ${cfg.appId}|${cfg.appSecret}` });
  if (!r.ok) return [];
  const scope = r.data.data?.granular_scopes?.find((s) => s.scope === "whatsapp_business_management");
  return (scope?.target_ids ?? []).filter((t) => /^\d{3,25}$/.test(t));
}

/** Erste Nummer (phone_number_id) einer WABA, wenn das Fenster sie nicht gemeldet hat. */
export async function firstPhoneNumberId(cfg: MetaSignupConfig, wabaId: string, token: string): Promise<string | null> {
  const url = new URL(`${GRAPH}/${cfg.graphVersion}/${wabaId}/phone_numbers`);
  const r = await graphGet<{ data?: Array<{ id?: string }> }>(url, { Authorization: `Bearer ${token}` });
  if (!r.ok) return null;
  const pid = r.data.data?.[0]?.id;
  return pid && /^\d{3,25}$/.test(pid) ? pid : null;
}

// ─── Verarbeitung ──────────────────────────────────────────────────────────────────────────

export type MetaSignupInput = {
  customerId: string;
  userId: string | null;
  path: ConnectPath | null;
  code: string | null;
  session: SessionInfo | null;
};

export type MetaSignupResult =
  | { status: "connected"; phone: string | null }
  | { status: "pending"; phone: string | null }
  | { status: "error"; fehler: MetaSignupFehler; detail?: string };

export type MetaSignupDeps = {
  config: () => MetaSignupConfig | null;
  partner: () => PartnerConfig | null;
  exchangeCode: typeof exchangeCode;
  sharedWabaIds: typeof sharedWabaIds;
  firstPhoneNumberId: typeof firstPhoneNumberId;
  createClient: (cfg: PartnerConfig, input: { email: string; name: string; customerId: string; sendEmail?: boolean }) => Promise<CreateClientResult>;
  submitNumber: typeof submitPartnerHostedNumber;
  listChannels: (cfg: PartnerConfig, limit?: number) => Promise<PartnerChannel[]>;
  finish: (customerId: string, channelId: string, clientId: string | null) => Promise<SelfConnectResult>;
  onConnected: (customerId: string, phone: string | null | undefined) => Promise<void>;
  followUp: (customerId: string, problem: string) => Promise<void>;
  sleep: (ms: number) => Promise<void>;
};

const DEFAULT_DEPS: MetaSignupDeps = {
  config: () => metaSignupConfig(),
  partner: partnerConfig,
  exchangeCode,
  sharedWabaIds,
  firstPhoneNumberId,
  createClient: createPartnerClient,
  submitNumber: submitPartnerHostedNumber,
  listChannels: listPartnerChannels,
  finish: finishChannel,
  onConnected,
  followUp: adminFollowUp,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

type Actor = { id?: string; role: string };

async function messpunkt(customerId: string, phase: "start" | "abbruch" | "erfolg" | "fehler", details: Record<string, unknown>, actor: Actor): Promise<void> {
  await audit("whatsapp.meta_signup", { entity: "Customer", entityId: customerId, customerId, details: { phase, ...details }, actor });
}

/** Messpunkt „Start“ (Knopf gedrückt). */
export async function metaSignupStart(customerId: string, userId: string | null, path: ConnectPath | null): Promise<void> {
  await messpunkt(customerId, "start", { weg: path }, { id: userId ?? undefined, role: "kunde" });
}

/** Messpunkt „Abbruch“ bzw. Fehler im Fenster (CANCEL, kein Code, SDK blockiert). */
export async function metaSignupAbbruch(customerId: string, userId: string | null, info: { session: SessionInfo | null; grund: MetaSignupFehler }): Promise<void> {
  const s = info.session;
  await messpunkt(
    customerId,
    "abbruch",
    { grund: info.grund, schritt: s?.currentStep ?? null, metaFehler: s?.errorCode ?? null, metaMeldung: s?.errorMessage ?? null, metaSession: s?.sessionId ?? null },
    { id: userId ?? undefined, role: "kunde" },
  );
}

/**
 * Ergebnis aus dem Meta-Fenster verarbeiten: prüfen, an 360dialog übergeben, Kanal zuordnen, Key holen, Webhook setzen.
 * Gibt nie den Business-Token oder Keys heraus; Fehler kommen als MetaSignupFehler mit klarer nächster Handlung.
 */
export async function processMetaSignup(input: MetaSignupInput, deps: Partial<MetaSignupDeps> = {}): Promise<MetaSignupResult> {
  const d: MetaSignupDeps = { ...DEFAULT_DEPS, ...deps };
  const { customerId } = input;
  const actor: Actor = { id: input.userId ?? undefined, role: "kunde" };
  const fail = async (fehler: MetaSignupFehler, detail: string, opts: { followUp?: boolean } = {}): Promise<MetaSignupResult> => {
    await messpunkt(customerId, "fehler", { fehler, detail: detail.slice(0, 200), weg: input.path }, actor);
    if (opts.followUp) await d.followUp(customerId, `Meta-Fenster: ${detail}`.slice(0, 300)).catch(() => {});
    return { status: "error", fehler, detail };
  };

  const cfg = d.config();
  const partner = d.partner();
  if (!cfg || !partner) return fail("nicht_verfuegbar", "Meta-Fenster nicht konfiguriert");

  const acc = await prisma.whatsAppAccount.findUnique({ where: { customerId }, select: { status: true, apiKeyEnc: true, phoneNumber: true, dialog360ClientId: true } });
  if (acc?.status === "connected" && acc.apiKeyEnc) return { status: "connected", phone: acc.phoneNumber };

  let wabaId = input.session?.wabaId ?? null;
  let phoneNumberId = input.session?.phoneNumberId ?? null;
  const businessId = input.session?.businessId ?? null;

  // Code tauschen und WABA prüfen (nur mit App-Secret). Der Token bleibt im Speicher dieser Anfrage.
  if (input.code && cfg.appSecret) {
    const t = await d.exchangeCode(cfg, input.code);
    if (t.ok) {
      const geteilt = await d.sharedWabaIds(cfg, t.token);
      if (wabaId && geteilt.length && !geteilt.includes(wabaId)) return fail("fehler", `WABA ${wabaId} nicht mit unserer App geteilt`, { followUp: true });
      wabaId = wabaId ?? geteilt[0] ?? null;
      if (wabaId && !phoneNumberId) phoneNumberId = await d.firstPhoneNumberId(cfg, wabaId, t.token);
    } else if (!wabaId) {
      // Ohne Sitzungsdaten und ohne Token gibt es nichts zu verbinden
      const abgelaufen = /expired|timeout|abgelaufen|has been used/i.test(t.error.message);
      return fail(abgelaufen ? "zeitueberschreitung" : "fehler", `Code-Tausch: ${t.error.message}`, { followUp: !abgelaufen });
    } else {
      console.warn("[meta-signup] Code-Tausch fehlgeschlagen, weiter mit den IDs aus dem Fenster:", t.error.message);
    }
  }
  if (!wabaId) return fail("fehler", "Meta hat keine WABA-ID gemeldet", { followUp: true });

  // Dieselbe WABA bei einem anderen Kunden? Dann nicht zuordnen.
  const fremd = await prisma.whatsAppAccount.findFirst({ where: { wabaId, customerId: { not: customerId } }, select: { id: true } });
  if (fremd) return fail("nummer_vergeben", `WABA ${wabaId} gehört schon einem anderen Kunden`);

  // 360dialog-Kunde: vorhandenen nehmen, sonst ohne E-Mail an den Kunden anlegen (partner_payload = unsere Kunden-ID)
  let clientId = acc?.dialog360ClientId ?? null;
  if (!clientId) {
    const kunde = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { name: true, users: { where: { role: "BUYER", teamRole: "owner" }, orderBy: { createdAt: "asc" }, take: 1, select: { email: true } } },
    });
    const email = kunde?.users[0]?.email;
    if (email) {
      const c = await d.createClient(partner, { email, name: kunde?.name ?? email, customerId, sendEmail: false });
      if (c.kind === "ok") clientId = c.clientId;
      else if (c.kind === "error") reportError(new Error(`360dialog Kunde anlegen (Meta-Fenster): ${c.status} ${c.message}`), "meta-signup-client", { customer: customerId });
    }
  }
  if (!clientId && !businessId) return fail("fehler", "Kein 360dialog-Kunde und keine Business-ID", { followUp: true });

  await prisma.whatsAppAccount.upsert({
    where: { customerId },
    create: { customerId, provider: "360dialog", status: "pending", wabaId, metaPhoneNumberId: phoneNumberId, connectFlow: "meta_fenster", dialog360ClientId: clientId },
    update: { status: "pending", wabaId, metaPhoneNumberId: phoneNumberId, connectFlow: "meta_fenster", ...(clientId ? { dialog360ClientId: clientId } : {}) },
  });

  // Nummer an 360dialog übergeben; 503 (Abrechnung kurz nicht lesbar) einmal kurz wiederholen
  const senden = () => d.submitNumber(partner, { solutionId: cfg.solutionId, wabaId: wabaId!, businessId, clientId, phoneNumberId });
  let sub: SubmitNumberResult = await senden();
  if (sub.kind === "retry") {
    await d.sleep(Math.min(sub.afterSeconds, 5) * 1000);
    sub = await senden();
  }
  if (sub.kind === "retry") {
    await prisma.whatsAppAccount.update({ where: { customerId }, data: { status: "error" } }).catch(() => {});
    return fail("zeitueberschreitung", "360dialog 503, später erneut");
  }
  if (sub.kind === "error") {
    await prisma.whatsAppAccount.update({ where: { customerId }, data: { status: "error" } }).catch(() => {});
    if (sub.errorCode === "timeout") return fail("zeitueberschreitung", "360dialog antwortet nicht");
    if (istNummerVergeben(sub.status, sub.message)) return fail("nummer_vergeben", `360dialog ${sub.status}: ${sub.message}`);
    return fail("fehler", `360dialog ${sub.status}: ${sub.message}`, { followUp: true });
  }

  // Channel suchen (WABA-ID), dann Key und Webhook wie beim Einladungs-Weg. Fehlt er noch: Partner-Webhook und Cron.
  let channel: PartnerChannel | undefined;
  try {
    const belegt = new Set(
      (await prisma.whatsAppAccount.findMany({ where: { dialog360ChannelId: { not: null }, customerId: { not: customerId } }, select: { dialog360ChannelId: true } })).map((r) => r.dialog360ChannelId!),
    );
    channel = (await d.listChannels(partner, 50)).find((c) => c.wabaExternalId === wabaId && !belegt.has(c.id) && c.availability !== "cancelled");
  } catch (err) {
    reportError(err, "meta-signup-channels", { customer: customerId });
  }
  let res: MetaSignupResult = { status: "pending", phone: channel?.phone ?? null };
  if (channel) {
    await prisma.whatsAppAccount.update({ where: { customerId }, data: { dialog360ChannelId: channel.id, ...(channel.clientId && !clientId ? { dialog360ClientId: channel.clientId } : {}) } });
    const f = await d.finish(customerId, channel.id, clientId ?? channel.clientId);
    if (f.status === "connected") res = { status: "connected", phone: f.phone ?? channel.phone };
    // Key klappt noch nicht (Nummer wird bei Meta noch freigeschaltet): Konto bleibt „pending“, der Cron holt nach
    else await prisma.whatsAppAccount.update({ where: { customerId }, data: { status: "pending" } }).catch(() => {});
  }
  await messpunkt(customerId, "erfolg", { ergebnis: res.status, weg: input.path, wabaId, phoneNumberId, channelId: channel?.id ?? null, clientId, codeGeprueft: !!(input.code && cfg.appSecret) }, actor);
  if (res.status === "connected") await d.onConnected(customerId, res.phone);
  return res;
}
