// WhatsApp verbinden über das Meta-Fenster (Embedded Signup v4, Partner-Hosted über 360dialog).
// Reine Daten und Funktionen für Browser, Server und Tests (kein Prisma, kein fetch).
// Ablauf und Quellen: lib/whatsapp/meta-signup.ts.

import type { ConnectPath } from "@/lib/whatsapp/connect-guide";

/** Weg zum Verbinden: Einladung von 360dialog (bisher) oder Meta-Fenster bei uns. */
export type WaConnectFlow = "einladung" | "meta_fenster";
export const WA_CONNECT_FLOWS: WaConnectFlow[] = ["einladung", "meta_fenster"];
export const FLOW_LABEL: Record<WaConnectFlow, string> = {
  einladung: "Einladung von 360dialog",
  meta_fenster: "Meta-Fenster bei uns",
};

export function parseFlow(v: unknown): WaConnectFlow | null {
  return v === "einladung" || v === "meta_fenster" ? v : null;
}

/**
 * Welcher Weg gilt? Ohne vollständige Meta-Konfiguration (Umgebungsvariablen) immer die Einladung.
 * Sonst die Einstellung beim Kunden, sonst der Standard aus den Admin-Einstellungen, sonst die Einladung.
 */
export function waehleFlow(input: { konfiguriert: boolean; kunde?: string | null; standard?: string | null }): WaConnectFlow {
  if (!input.konfiguriert) return "einladung";
  return parseFlow(input.kunde) ?? parseFlow(input.standard) ?? "einladung";
}

/** Daten für den Knopf im Browser (nur öffentliche IDs, kein Geheimnis). */
export type MetaFensterConfig = { appId: string; configId: string; graphVersion: string };

/** Ergebnis aus dem message-Event WA_EMBEDDED_SIGNUP. */
export type SessionInfo = {
  event: "FINISH" | "FINISH_ONLY_WABA" | "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" | "CANCEL";
  wabaId: string | null;
  phoneNumberId: string | null;
  businessId: string | null;
  currentStep: string | null;
  errorMessage: string | null;
  errorCode: string | null;
  sessionId: string | null;
};

const EVENTS = new Set<SessionInfo["event"]>(["FINISH", "FINISH_ONLY_WABA", "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", "CANCEL"]);
const id = (v: unknown) => (typeof v === "string" || typeof v === "number") && /^\d{3,25}$/.test(String(v)) ? String(v) : null;
const txt = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number") && String(v).trim() ? String(v).trim().slice(0, max) : null;

/**
 * message-Event von Meta auswerten (event.data als String oder Objekt). Unbekanntes → null.
 * Format: { type: "WA_EMBEDDED_SIGNUP", event: "FINISH" | …, data: { waba_id, phone_number_id, business_id } }
 * bzw. bei Abbruch { event: "CANCEL", data: { current_step } } oder { data: { error_message, error_code, session_id } }.
 */
export function parseSessionInfo(raw: unknown): SessionInfo | null {
  let obj: unknown = raw;
  if (typeof raw === "string") {
    if (raw.length > 20_000) return null;
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const o = obj as { type?: unknown; event?: unknown; data?: Record<string, unknown> } | null;
  if (!o || typeof o !== "object" || o.type !== "WA_EMBEDDED_SIGNUP") return null;
  const event = typeof o.event === "string" && EVENTS.has(o.event as SessionInfo["event"]) ? (o.event as SessionInfo["event"]) : null;
  if (!event) return null;
  const d = o.data && typeof o.data === "object" ? o.data : {};
  return {
    event,
    wabaId: id(d.waba_id),
    phoneNumberId: id(d.phone_number_id),
    businessId: id(d.business_id),
    currentStep: txt(d.current_step, 80),
    errorMessage: txt(d.error_message, 300),
    errorCode: txt(d.error_code, 40),
    sessionId: txt(d.session_id, 80),
  };
}

/** Nur Nachrichten von facebook.com annehmen (wie in Metas Beispiel). */
export function istMetaOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname;
    return new URL(origin).protocol === "https:" && (host === "facebook.com" || host.endsWith(".facebook.com"));
  } catch {
    return false;
  }
}

/** Coexistence (Nummer aus der WhatsApp Business App) über featureType, sonst Standard-Ablauf. */
export function loginExtras(path: ConnectPath | null): Record<string, unknown> {
  return path === "business" ? { setup: {}, featureType: "whatsapp_business_app_onboarding" } : { setup: {} };
}

/** Fehlerfälle mit klarer nächster Handlung (Oberfläche: meta-signup.tsx). */
export type MetaSignupFehler = "abgebrochen" | "meta_abgelehnt" | "nummer_vergeben" | "zeitueberschreitung" | "blockiert" | "nicht_verfuegbar" | "fehler";

export const FEHLER_TEXT: Record<MetaSignupFehler, { titel: string; text: string; nochmal: boolean }> = {
  abgebrochen: { titel: "Das Fenster wurde geschlossen", text: "Es ist nichts verloren. Starten Sie einfach noch einmal, Meta merkt sich Ihre Angaben meist.", nochmal: true },
  meta_abgelehnt: { titel: "Meta hat das Verbinden nicht abgeschlossen", text: "Passen Sie die Angabe aus der Meldung an und starten Sie noch einmal.", nochmal: true },
  nummer_vergeben: {
    titel: "Diese Nummer ist schon woanders verbunden",
    text: "Sie hängt bei einem anderen Anbieter oder in einem anderen Meta-Portfolio. Lassen Sie sie dort freigeben oder nehmen Sie eine andere Nummer.",
    nochmal: true,
  },
  zeitueberschreitung: { titel: "Das hat zu lange gedauert", text: "Bitte starten Sie noch einmal. Ihre Angaben bei Meta bleiben erhalten.", nochmal: true },
  blockiert: {
    titel: "Das Fenster von Meta lädt nicht",
    text: "Erlauben Sie Pop-ups für diese Seite. Auf Firmengeräten ist Facebook oft gesperrt, dann nehmen Sie einen privaten Computer.",
    nochmal: true,
  },
  nicht_verfuegbar: { titel: "Das Verbinden ist gerade nicht verfügbar", text: "Wir richten WhatsApp gern gemeinsam mit Ihnen ein.", nochmal: false },
  fehler: { titel: "Das hat nicht geklappt", text: "Wir haben eine Nachricht bekommen und melden uns. Sie können es auch gleich noch einmal versuchen.", nochmal: true },
};

/** Fehlertext von 360dialog bzw. Meta grob einordnen: Nummer schon woanders verbunden? */
export function istNummerVergeben(status: number, message: string | null | undefined): boolean {
  const m = (message ?? "").toLowerCase();
  return status === 409 || /already (registered|connected|exists|in use|onboarded)|belongs to another|another (partner|business|provider)|in use by/.test(m);
}

/** Abbruch im Fenster: mit Meldung von Meta → meta_abgelehnt, sonst abgebrochen. */
export function fehlerAusAbbruch(s: SessionInfo | null): MetaSignupFehler {
  return s?.errorMessage ? "meta_abgelehnt" : "abgebrochen";
}
