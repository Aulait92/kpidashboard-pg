// Lauf eines Bezugs als Tabelle und Nachsenden nicht zugestellter Leads (Ole, 10.12.2026, Fall Marco Rutsch:
// Leads per Mail statt Pipedrive, zusätzlich in ein Google Sheet, auch die bisher zugestellten und die nicht zugestellten).
//
// - Lauf = die neueste bezahlte Bestellung des Bezugs (z. B. 270 Katzenleads); Leads mit dieser orderId.
// - Tabelle als CSV unter einer geheimen Adresse (HMAC aus der Bezug-ID, kein Datenbankfeld). Im Google Sheet:
//   =IMPORTDATA("<Adresse>") aktualisiert sich selbst, neue Leads kommen automatisch dazu.
// - Nachsenden: Leads des Laufs, die per Pipedrive nicht angekommen sind, über den jetzigen Lieferweg (E-Mail) zustellen;
//   die Pipedrive-Lieferung wird „umgeleitet“ und nicht mehr wiederholt.

import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

type Answer = { label?: string; value?: string };

export function laufToken(subId: string, key = process.env.ENCRYPTION_KEY ?? ""): string {
  if (!key) throw new Error("ENCRYPTION_KEY fehlt");
  return `${subId}.${createHmac("sha256", key).update(`ppl-lauf:${subId}`).digest("base64url").slice(0, 32)}`;
}

/** Token prüfen; liefert die Bezug-ID oder null. */
export function laufTokenPruefen(token: string, key = process.env.ENCRYPTION_KEY ?? ""): string | null {
  const subId = token.split(".")[0];
  if (!subId || !key) return null;
  const soll = Buffer.from(laufToken(subId, key));
  const ist = Buffer.from(token);
  return soll.length === ist.length && timingSafeEqual(soll, ist) ? subId : null;
}

export async function laufBestellung(subId: string) {
  return prisma.leadOrder.findFirst({
    where: { subscriptionId: subId, status: { in: ["paid", "processing"] } },
    orderBy: { periodStart: "desc" },
    select: { id: true, periodStart: true, quantity: true, createdAt: true },
  });
}

export type LaufZeile = {
  eingang: Date;
  zustellung: string;
  name: string | null;
  telefon: string | null;
  email: string | null;
  antworten: { label: string; value: string }[];
  id: string;
};

/** Zustellstand in Worten (für die Tabelle). */
export function zustellText(l: { emailedAt: Date | null; pipedrive: string | null }): string {
  if (l.pipedrive === "ok") return "Pipedrive";
  if (l.emailedAt) return "E-Mail";
  if (l.pipedrive === "umgeleitet") return "E-Mail (nachgesendet)";
  if (l.pipedrive) return "nicht zugestellt";
  return "Kundenbereich";
}

export async function laufZeilen(subId: string): Promise<LaufZeile[]> {
  const order = await laufBestellung(subId);
  if (!order) return [];
  const leads = await prisma.lead.findMany({
    // Lauf = Leads der Bestellung plus kostenlose Zusatzleads seit Beginn des Laufs (freiLeads, Ole 10.12.2026)
    where: { subscriptionId: subId, isTest: false, erasedAt: null, OR: [{ orderId: order.id }, { freiLead: true, createdAt: { gte: order.createdAt } }] },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, phone: true, email: true, formData: true, createdAt: true, emailedAt: true, pipedriveLieferung: { select: { status: true } } },
  });
  return leads.map((l) => ({
    eingang: l.createdAt,
    zustellung: zustellText({ emailedAt: l.emailedAt, pipedrive: l.pipedriveLieferung?.status ?? null }),
    name: l.name,
    telefon: l.phone ? `+${l.phone.replace(/^\+/, "")}` : null,
    email: l.email,
    antworten: (Array.isArray(l.formData) ? (l.formData as Answer[]) : []).flatMap((a) => (a?.label && a?.value ? [{ label: String(a.label), value: String(a.value) }] : [])),
    id: l.id,
  }));
}

const KONTAKT = /^(name|vorname|nachname|telefon|telefonnummer|handy|e-?mail|phone|email|full.?name|first.?name|last.?name)$/i;

/** CSV (Komma, UTF-8 mit BOM), Spalten: Eingang, Zustellung, Name, Telefon, E-Mail, alle Fragen, Lead-ID. */
export function laufCsv(zeilen: LaufZeile[]): string {
  const fragen: string[] = [];
  for (const z of zeilen) for (const a of z.antworten) if (!KONTAKT.test(a.label.trim()) && !fragen.includes(a.label)) fragen.push(a.label);
  const esc = (v: string | null | undefined) => {
    const s = (v ?? "").replace(/\r?\n/g, " ");
    // Formeln in Tabellen nicht ausführen lassen
    const sicher = /^[=+\-@]/.test(s) && !/^\+\d/.test(s) ? `'${s}` : s;
    return /[",;]/.test(sicher) ? `"${sicher.replace(/"/g, '""')}"` : sicher;
  };
  const datum = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const kopf = ["Eingang", "Zustellung", "Name", "Telefon", "E-Mail", ...fragen, "Lead-ID"];
  const rows = zeilen.map((z) => {
    const m = new Map(z.antworten.map((a) => [a.label, a.value]));
    return [datum.format(z.eingang), z.zustellung, z.name, z.telefon, z.email, ...fragen.map((f) => m.get(f) ?? ""), z.id].map(esc).join(",");
  });
  return "﻿" + [kopf.map(esc).join(","), ...rows].join("\n") + "\n";
}

/** Nicht per Pipedrive zugestellte Leads des Laufs (noch nicht per Mail raus). */
export async function nichtZugestellt(subId: string): Promise<string[]> {
  const order = await laufBestellung(subId);
  if (!order) return [];
  const leads = await prisma.lead.findMany({
    where: {
      subscriptionId: subId,
      orderId: order.id,
      isTest: false,
      erasedAt: null,
      emailedAt: null,
      pipedriveLieferung: { status: { in: ["offen", "laeuft", "fehler", "aufgegeben"] } },
    },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  return leads.map((l) => l.id);
}

/** Über den jetzigen Lieferweg nachsenden (nur wenn der Bezug nicht mehr auf Pipedrive steht). */
export async function nachsenden(subId: string): Promise<{ gesendet: number; fehler: number }> {
  const sub = await prisma.leadSubscription.findUniqueOrThrow({ where: { id: subId } });
  if (sub.delivery === "pipedrive") throw new Error("Bezug liefert noch an Pipedrive. Erst den Lieferweg umstellen.");
  const { sendDelivery } = await import("@/lib/ppl/delivery");
  let gesendet = 0;
  let fehler = 0;
  for (const id of await nichtZugestellt(subId)) {
    const r = await sendDelivery(id, sub);
    if (r.ok) {
      gesendet++;
      await prisma.pipedriveLieferung.updateMany({ where: { leadId: id }, data: { status: "umgeleitet", naechsterVersuch: null, laeuftSeit: null } });
    } else fehler++;
  }
  return { gesendet, fehler };
}
