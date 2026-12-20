"use server";

import { redirect } from "next/navigation";
import { checkLimit, requestIp } from "@/lib/rate-limit";
import type { TerminFormState } from "@/components/termin/termin-form";
import {
  bookSalesMeeting,
  cancelSalesMeeting,
  loadBookingType,
  parseBookingInput,
  recordPreparation,
  rescheduleSalesMeeting,
  verifyContactToken,
} from "@/lib/vertrieb/buchung";
import { anspracheTermin, buchungsFehler, eingabeFehler } from "@/lib/vertrieb/termin-texte";

// Öffentliche Vertriebs-Buchung (/termin), ohne Login: alles serverseitig prüfen.

// Fehlermeldungen in der Ansprache der Seite: eingebettet (einbetten=1) Du, sonst Sie (lib/vertrieb/termin-texte.ts).
const BOOK_ERRORS = buchungsFehler("sie");

const embedQ = (fd: FormData) => (fd.get("einbetten") === "1" ? "einbetten=1&" : "");

function valuesOf(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of ["start", "name", "email", "phone", "company", "role", "interest", "message", "consent"]) {
    const v = fd.get(k);
    if (typeof v === "string") out[k] = v.slice(0, 1000);
  }
  return out;
}

export async function bookTerminAction(_prev: TerminFormState, fd: FormData): Promise<TerminFormState> {
  const values = valuesOf(fd);
  const an = anspracheTermin(fd.get("einbetten") === "1");
  const fehler = buchungsFehler(an);
  if (!checkLimit("publicBooking", await requestIp()).ok) return { error: fehler.zuViele, values };
  // Bot-Falle: unsichtbares Feld ausgefüllt UND blitzschnell abgeschickt
  const renderedAt = Number(fd.get("rendered_at") ?? 0);
  if (String(fd.get("zq_hp_field") ?? "").trim() && (!renderedAt || Date.now() - renderedAt < 3000)) return { error: fehler.error, values };

  const type = await loadBookingType(String(fd.get("art") ?? ""));
  if (!type?.active) return { error: fehler.unavailable, values };
  const start = new Date(String(fd.get("start") ?? ""));
  if (Number.isNaN(start.getTime())) return { error: fehler.zeit, values };
  const parsed = parseBookingInput(fd);
  if (!parsed.ok) return { error: eingabeFehler(an)[parsed.error], values };

  const res = await bookSalesMeeting({ type, start, input: parsed.input, knownContactId: verifyContactToken(String(fd.get("k") ?? "")) });
  if (!res.ok) return { error: fehler[res.error], values: { ...values, start: res.error === "taken" || res.error === "slot" ? "" : values.start } };
  const q = `${embedQ(fd)}gebucht=1`;
  redirect(type.thanksPage ? `/termin/danke/${res.manageToken}?${q}` : `/termin/verwalten/${res.manageToken}?${q}`);
}

export async function rescheduleTerminAction(_prev: TerminFormState, fd: FormData): Promise<TerminFormState> {
  if (!checkLimit("publicBooking", await requestIp()).ok) return { error: "Bitte versuchen Sie es in ein paar Minuten erneut." };
  const token = String(fd.get("token") ?? "");
  const start = new Date(String(fd.get("start") ?? ""));
  if (Number.isNaN(start.getTime())) return { error: BOOK_ERRORS.zeit };
  const res = await rescheduleSalesMeeting(token, start);
  if (!res.ok) return { error: BOOK_ERRORS[res.error] };
  redirect(`/termin/verwalten/${res.token}?${embedQ(fd)}verschoben=1`);
}

export async function cancelTerminAction(fd: FormData): Promise<void> {
  const token = String(fd.get("token") ?? "");
  if (!checkLimit("publicBooking", await requestIp()).ok) redirect(`/termin/verwalten/${token}?${embedQ(fd)}fehler=1`);
  const res = await cancelSalesMeeting(token, { reason: String(fd.get("reason") ?? ""), by: "invitee" });
  redirect(`/termin/verwalten/${token}?${embedQ(fd)}${res.ok ? "abgesagt=1" : "fehler=1"}`);
}

/** Danke-Seite: „Video angesehen“ bzw. „Demo geöffnet“ am Kontakt vermerken (nur mit Buchungs-Token). */
export async function recordPreparationAction(token: string, what: "video" | "demo"): Promise<void> {
  if (what !== "video" && what !== "demo") return;
  if (!checkLimit("publicBooking", await requestIp()).ok) return;
  await recordPreparation(String(token), what).catch(() => {});
}
