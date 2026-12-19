// WhatsApp verbinden über das Meta-Fenster (lib/whatsapp/meta-signup.ts): Freigabe per Umgebungsvariablen,
// Auswertung der Antwort aus dem Fenster und Fehlerfälle mit gemockten APIs.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  account: null as null | Record<string, unknown>,
  fremd: null as null | { id: string },
  kunde: { name: "Muster GmbH", users: [{ email: "inhaber@example.de" }] },
  upserts: [] as unknown[],
  updates: [] as unknown[],
  audits: [] as Array<{ action: string; details: Record<string, unknown> }>,
  belegt: [] as Array<{ dialog360ChannelId: string }>,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    whatsAppAccount: {
      findUnique: async () => h.account,
      findFirst: async () => h.fremd,
      findMany: async () => h.belegt,
      upsert: async (a: unknown) => {
        h.upserts.push(a);
        return {};
      },
      update: async (a: unknown) => {
        h.updates.push(a);
        return {};
      },
    },
    customer: { findUnique: async () => h.kunde },
    setupSettings: { findUnique: async () => null },
  },
}));
vi.mock("@/lib/audit", () => ({
  audit: async (action: string, opts: { details: Record<string, unknown> }) => {
    h.audits.push({ action, details: opts.details });
  },
}));
vi.mock("@/lib/monitoring", () => ({ reportError: () => {} }));
vi.mock("@/lib/push", () => ({ sendToAdmins: async () => {} }));
vi.mock("@/lib/whatsapp/template-submit", () => ({ submitTemplatesForCustomer: async () => ({}) }));

import { metaSignupConfig, processMetaSignup, type MetaSignupConfig, type MetaSignupDeps } from "@/lib/whatsapp/meta-signup";
import { fehlerAusAbbruch, istMetaOrigin, istNummerVergeben, loginExtras, parseSessionInfo, waehleFlow } from "@/lib/whatsapp/meta-signup-shared";
import type { PartnerChannel, PartnerConfig } from "@/lib/whatsapp/dialog360-partner";

const CFG: MetaSignupConfig = { appId: "1234567890", configId: "9876543210", solutionId: "555", appSecret: "geheim", graphVersion: "v25.0" };
const PARTNER: PartnerConfig = { partnerId: "PaRtNeR1", apiKey: "k", hubUrl: "https://hub.example", onboardingUrl: "https://x" };
const kanal = (p: Partial<PartnerChannel> = {}): PartnerChannel => ({
  id: "ch1",
  clientId: "cl1",
  clientName: null,
  partnerPayload: "cust1",
  contactEmail: null,
  phone: "4915112345678",
  name: "Muster",
  availability: "ready",
  createdAt: null,
  wabaExternalId: "111222333",
  ...p,
});
const FINISH = { type: "WA_EMBEDDED_SIGNUP", event: "FINISH", data: { waba_id: "111222333", phone_number_id: "444555666", business_id: "777888999" } };

function deps(over: Partial<MetaSignupDeps> = {}): Partial<MetaSignupDeps> {
  return {
    config: () => CFG,
    partner: () => PARTNER,
    exchangeCode: vi.fn(async () => ({ ok: true as const, token: "tok" })),
    sharedWabaIds: vi.fn(async () => ["111222333"]),
    firstPhoneNumberId: vi.fn(async () => "444555666"),
    createClient: vi.fn(async () => ({ kind: "ok" as const, clientId: "cl1" })),
    submitNumber: vi.fn(async () => ({ kind: "ok" as const })),
    listChannels: vi.fn(async () => [kanal()]),
    finish: vi.fn(async () => ({ status: "connected" as const, phone: "4915112345678" })),
    onConnected: vi.fn(async () => {}),
    followUp: vi.fn(async () => {}),
    sleep: async () => {},
    ...over,
  };
}
const input = (p: Partial<Parameters<typeof processMetaSignup>[0]> = {}) => ({ customerId: "cust1", userId: "u1", path: "neu" as const, code: "AQB_code_1234567890", session: parseSessionInfo(JSON.stringify(FINISH)), ...p });

const ENV = { ...process.env };
beforeEach(() => {
  h.account = null;
  h.fremd = null;
  h.upserts = [];
  h.updates = [];
  h.audits = [];
  h.belegt = [];
});
afterEach(() => {
  process.env = { ...ENV };
});

describe("Meta-Fenster: Freigabe per Umgebungsvariablen", () => {
  const env = { META_WA_APP_ID: "1234567890", META_WA_ES_CONFIG_ID: "9876543210", META_WA_SOLUTION_ID: "555" } as unknown as NodeJS.ProcessEnv;
  it("nur mit App-ID, Konfigurations-ID, Solution-ID und 360dialog-Partner", () => {
    expect(metaSignupConfig(env, () => true)).toMatchObject({ appId: "1234567890", configId: "9876543210", solutionId: "555", appSecret: null, graphVersion: "v25.0" });
    expect(metaSignupConfig({ ...env, META_WA_ES_CONFIG_ID: "" }, () => true)).toBeNull();
    expect(metaSignupConfig({ ...env, META_WA_SOLUTION_ID: undefined }, () => true)).toBeNull();
    expect(metaSignupConfig(env, () => false)).toBeNull();
    expect(metaSignupConfig({ ...env, META_WA_APP_ID: "abc" }, () => true)).toBeNull();
    expect(metaSignupConfig({ ...env, META_WA_GRAPH_VERSION: "v26.0", META_WA_APP_SECRET: "s" }, () => true)).toMatchObject({ graphVersion: "v26.0", appSecret: "s" });
  });
  it("ohne Konfiguration immer Einladung, sonst Kunde vor Standard", () => {
    expect(waehleFlow({ konfiguriert: false, kunde: "meta_fenster", standard: "meta_fenster" })).toBe("einladung");
    expect(waehleFlow({ konfiguriert: true })).toBe("einladung");
    expect(waehleFlow({ konfiguriert: true, standard: "meta_fenster" })).toBe("meta_fenster");
    expect(waehleFlow({ konfiguriert: true, kunde: "einladung", standard: "meta_fenster" })).toBe("einladung");
    expect(waehleFlow({ konfiguriert: true, kunde: "quatsch", standard: "meta_fenster" })).toBe("meta_fenster");
  });
});

describe("Meta-Fenster: Antwort aus dem Fenster", () => {
  it("liest FINISH, CANCEL mit Schritt und CANCEL mit Fehlermeldung", () => {
    expect(parseSessionInfo(JSON.stringify(FINISH))).toMatchObject({ event: "FINISH", wabaId: "111222333", phoneNumberId: "444555666", businessId: "777888999" });
    expect(parseSessionInfo({ type: "WA_EMBEDDED_SIGNUP", event: "CANCEL", data: { current_step: "PHONE_NUMBER_SETUP" } })).toMatchObject({ event: "CANCEL", currentStep: "PHONE_NUMBER_SETUP", wabaId: null });
    const err = parseSessionInfo({ type: "WA_EMBEDDED_SIGNUP", event: "CANCEL", data: { error_message: "Your verified name violates WhatsApp guidelines.", error_code: "524126", session_id: "f34b" } });
    expect(err).toMatchObject({ errorCode: "524126", sessionId: "f34b" });
    expect(fehlerAusAbbruch(err)).toBe("meta_abgelehnt");
    expect(fehlerAusAbbruch(parseSessionInfo({ type: "WA_EMBEDDED_SIGNUP", event: "CANCEL", data: {} }))).toBe("abgebrochen");
    expect(fehlerAusAbbruch(null)).toBe("abgebrochen");
  });
  it("verwirft Fremdes und ungültige IDs", () => {
    expect(parseSessionInfo("kein json")).toBeNull();
    expect(parseSessionInfo({ type: "ANDERES", event: "FINISH" })).toBeNull();
    expect(parseSessionInfo({ type: "WA_EMBEDDED_SIGNUP", event: "NEU" })).toBeNull();
    expect(parseSessionInfo({ type: "WA_EMBEDDED_SIGNUP", event: "FINISH", data: { waba_id: "1; DROP" } })?.wabaId).toBeNull();
  });
  it("nimmt Nachrichten nur von facebook.com an", () => {
    expect(istMetaOrigin("https://www.facebook.com")).toBe(true);
    expect(istMetaOrigin("https://web.facebook.com")).toBe(true);
    expect(istMetaOrigin("https://evilfacebook.com")).toBe(false);
    expect(istMetaOrigin("http://www.facebook.com")).toBe(false);
    expect(istMetaOrigin("quatsch")).toBe(false);
  });
  it("Coexistence nur beim Weg WhatsApp Business App", () => {
    expect(loginExtras("business")).toEqual({ setup: {}, featureType: "whatsapp_business_app_onboarding" });
    expect(loginExtras("neu")).toEqual({ setup: {} });
    expect(loginExtras(null)).not.toHaveProperty("sessionInfoVersion");
  });
  it("erkennt „Nummer schon woanders verbunden“", () => {
    expect(istNummerVergeben(409, "")).toBe(true);
    expect(istNummerVergeben(400, "Phone number already registered with another partner")).toBe(true);
    expect(istNummerVergeben(400, "solution_id invalid")).toBe(false);
  });
});

describe("Meta-Fenster: Verarbeitung auf dem Server", () => {
  it("Erfolg: Code geprüft, Nummer übergeben, Kanal gefunden, verbunden", async () => {
    const d = deps();
    const r = await processMetaSignup(input(), d);
    expect(r).toEqual({ status: "connected", phone: "4915112345678" });
    expect(d.submitNumber).toHaveBeenCalledWith(PARTNER, { solutionId: "555", wabaId: "111222333", businessId: "777888999", clientId: "cl1", phoneNumberId: "444555666" });
    expect(d.createClient).toHaveBeenCalledWith(PARTNER, expect.objectContaining({ email: "inhaber@example.de", customerId: "cust1", sendEmail: false }));
    expect(d.finish).toHaveBeenCalledWith("cust1", "ch1", "cl1");
    expect(d.onConnected).toHaveBeenCalled();
    expect(h.upserts[0]).toMatchObject({ create: { connectFlow: "meta_fenster", wabaId: "111222333", metaPhoneNumberId: "444555666" } });
    expect(h.audits.at(-1)).toMatchObject({ action: "whatsapp.meta_signup", details: { phase: "erfolg", ergebnis: "connected" } });
  });

  it("Kanal noch nicht da: „pending“, kein Fehler", async () => {
    const d = deps({ listChannels: vi.fn(async () => []) });
    const r = await processMetaSignup(input(), d);
    expect(r).toEqual({ status: "pending", phone: null });
    expect(d.finish).not.toHaveBeenCalled();
  });

  it("ohne Sitzungsdaten: WABA und Nummer über Token und debug_token", async () => {
    const d = deps();
    const r = await processMetaSignup(input({ session: null }), d);
    expect(r.status).toBe("connected");
    expect(d.firstPhoneNumberId).toHaveBeenCalledWith(CFG, "111222333", "tok");
  });

  it("WABA nicht mit unserer App geteilt: Fehler, nichts übergeben", async () => {
    const d = deps({ sharedWabaIds: vi.fn(async () => ["999"]) });
    const r = await processMetaSignup(input(), d);
    expect(r).toMatchObject({ status: "error", fehler: "fehler" });
    expect(d.submitNumber).not.toHaveBeenCalled();
    expect(d.followUp).toHaveBeenCalled();
  });

  it("Code abgelaufen und keine Sitzungsdaten: Zeitüberschreitung", async () => {
    const d = deps({ exchangeCode: vi.fn(async () => ({ ok: false as const, error: { message: "This authorization code has expired.", code: 100 } })) });
    const r = await processMetaSignup(input({ session: null }), d);
    expect(r).toMatchObject({ status: "error", fehler: "zeitueberschreitung" });
  });

  it("Code-Tausch scheitert, IDs aus dem Fenster reichen", async () => {
    const d = deps({ exchangeCode: vi.fn(async () => ({ ok: false as const, error: { message: "boom", code: null } })) });
    const r = await processMetaSignup(input(), d);
    expect(r.status).toBe("connected");
  });

  it("Nummer schon bei einem anderen Anbieter (360dialog 409)", async () => {
    const d = deps({ submitNumber: vi.fn(async () => ({ kind: "error" as const, status: 409, message: "already exists", errorCode: null })) });
    const r = await processMetaSignup(input(), d);
    expect(r).toMatchObject({ status: "error", fehler: "nummer_vergeben" });
    expect(d.followUp).not.toHaveBeenCalled();
  });

  it("WABA gehört schon einem anderen Kunden", async () => {
    h.fremd = { id: "x" };
    const d = deps();
    const r = await processMetaSignup(input(), d);
    expect(r).toMatchObject({ status: "error", fehler: "nummer_vergeben" });
    expect(d.submitNumber).not.toHaveBeenCalled();
  });

  it("360dialog antwortet nicht: Zeitüberschreitung", async () => {
    const d = deps({ submitNumber: vi.fn(async () => ({ kind: "error" as const, status: 0, message: "Zeitüberschreitung", errorCode: "timeout" })) });
    expect(await processMetaSignup(input(), d)).toMatchObject({ status: "error", fehler: "zeitueberschreitung" });
  });

  it("360dialog 503: einmal wiederholen, dann klappt es", async () => {
    const submit = vi.fn().mockResolvedValueOnce({ kind: "retry", afterSeconds: 2 }).mockResolvedValueOnce({ kind: "ok" });
    const d = deps({ submitNumber: submit });
    expect((await processMetaSignup(input(), d)).status).toBe("connected");
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it("anderer 360dialog-Fehler: Fehler mit Aufgabe für uns", async () => {
    const d = deps({ submitNumber: vi.fn(async () => ({ kind: "error" as const, status: 400, message: "solution not active", errorCode: null })) });
    expect(await processMetaSignup(input(), d)).toMatchObject({ status: "error", fehler: "fehler" });
    expect(d.followUp).toHaveBeenCalled();
  });

  it("nicht konfiguriert: nicht verfügbar", async () => {
    expect(await processMetaSignup(input(), deps({ config: () => null }))).toMatchObject({ status: "error", fehler: "nicht_verfuegbar" });
  });

  it("schon verbunden: nichts tun", async () => {
    h.account = { status: "connected", apiKeyEnc: "x", phoneNumber: "49151", dialog360ClientId: "cl1" };
    const d = deps();
    expect(await processMetaSignup(input(), d)).toEqual({ status: "connected", phone: "49151" });
    expect(d.submitNumber).not.toHaveBeenCalled();
  });

  it("vorhandener 360dialog-Kunde wird genutzt, kein neuer angelegt", async () => {
    h.account = { status: "invited", apiKeyEnc: null, phoneNumber: null, dialog360ClientId: "clAlt" };
    const d = deps();
    await processMetaSignup(input(), d);
    expect(d.createClient).not.toHaveBeenCalled();
    expect(d.submitNumber).toHaveBeenCalledWith(PARTNER, expect.objectContaining({ clientId: "clAlt" }));
  });
});

describe("360dialog: Nummer aus dem Meta-Fenster übergeben", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("schickt solution_id, waba_external_id, client_id, channel_external_id und is_partner_hosted_es", async () => {
    const { submitPartnerHostedNumber } = await import("@/lib/whatsapp/dialog360-partner");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ solution_id: "555" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await submitPartnerHostedNumber(PARTNER, { solutionId: "555", wabaId: "111", clientId: "cl1", phoneNumberId: "444" });
    expect(r).toEqual({ kind: "ok" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://hub.example/api/v2/partners/PaRtNeR1/account_sharing/numbers");
    expect(JSON.parse(String(init.body))).toEqual({ solution_id: "555", waba_external_id: "111", client_id: "cl1", channel_external_id: "444", is_partner_hosted_es: true });
  });
  it("503 → später, 422 → Fehler mit Code", async () => {
    const { submitPartnerHostedNumber } = await import("@/lib/whatsapp/dialog360-partner");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503, headers: { "retry-after": "7" } })));
    expect(await submitPartnerHostedNumber(PARTNER, { solutionId: "5", wabaId: "1", clientId: "c" })).toEqual({ kind: "retry", afterSeconds: 7 });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ meta: { developer_message: "Number in use", http_code: 422, success: false, error_code: "number_in_use" } }), { status: 422 })));
    expect(await submitPartnerHostedNumber(PARTNER, { solutionId: "5", wabaId: "1", clientId: "c" })).toEqual({ kind: "error", status: 422, message: "Number in use", errorCode: "number_in_use" });
  });
});

describe("CSP: Facebook-SDK nur in der Einrichtung", () => {
  it("erlaubt connect.facebook.net und facebook.com-Frames nur mit metaSdk", async () => {
    const { contentSecurityPolicy, securityHeaderRules } = await import("@/lib/security-headers");
    expect(contentSecurityPolicy({ metaSdk: true })).toMatch(/script-src [^;]*https:\/\/connect\.facebook\.net/);
    expect(contentSecurityPolicy({ metaSdk: true })).toMatch(/frame-src [^;]*https:\/\/www\.facebook\.com/);
    expect(contentSecurityPolicy()).not.toContain("facebook");
    expect(securityHeaderRules().some((r) => r.source === "/buyer/einrichtung")).toBe(true);
  });
});
