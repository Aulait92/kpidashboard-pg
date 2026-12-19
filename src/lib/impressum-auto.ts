// Impressum automatisch von der Webseite ziehen (Ole, 19.12.2026): Bisher las nur der Onboarding-Cron das Impressum
// (lib/onboarding-cron.ts checkWebsites mit salesContact.url). Fehlt danach eine Impressum-Adresse, versucht die
// Einrichtung es beim Öffnen EINMAL selbst (Merker websiteInfo.autoVersuchAt gegen Dauerschleifen), mit kurzer Frist.
// Webseite der Reihe nach: Adresse am Vertriebskontakt, sonst die Domain aus der E-Mail des Kunden (Logins) bzw. des
// Vertriebskontakts, nie eine Freemail-Domain. Abruf nur über lib/impressum.ts (normalizeUrl, resolvesPrivate).
// Tippt der Vermittler nur seine Webseite ein, sucht impressumVonWebseite dort das Impressum.

import { prisma } from "@/lib/prisma";
import { readImpressum, type ImpressumInfo } from "@/lib/impressum";
import { reportError } from "@/lib/monitoring";

/** Freemail- und Provider-Domains: daraus keine Webseite ableiten. */
export const FREEMAIL = new Set([
  "gmail.com", "googlemail.com", "web.de", "gmx.de", "gmx.net", "gmx.at", "gmx.ch", "gmx.com", "t-online.de", "outlook.com", "outlook.de",
  "hotmail.com", "hotmail.de", "live.com", "live.de", "msn.com", "icloud.com", "me.com", "mac.com", "yahoo.com", "yahoo.de", "ymail.com",
  "freenet.de", "posteo.de", "posteo.net", "mail.de", "aol.com", "aol.de", "arcor.de", "online.de", "1und1.de", "vodafone.de",
  "kabelmail.de", "mailbox.org", "proton.me", "protonmail.com", "protonmail.ch", "tutanota.com", "tutanota.de", "tuta.io", "email.de",
  "magenta.de", "unitybox.de", "netcologne.de", "ewe.net", "o2online.de", "gmail.de",
]);

/** Domain einer E-Mail-Adresse als Webseite (null: keine Adresse, Freemail oder Platzhalter). */
export function webseiteAusEmail(email: string | null | undefined): string | null {
  const m = /^[^\s@]+@([a-z0-9.-]+\.[a-z]{2,})$/i.exec((email ?? "").trim());
  if (!m) return null;
  const roh = m[1].toLowerCase();
  if (FREEMAIL.has(roh)) return null;
  // mail.agentur.de → agentur.de (aber mail.de bleibt mail.de)
  const domain = /^(mail|email|post)\.[^.]+\.[a-z]{2,}$/.test(roh) ? roh.replace(/^(mail|email|post)\./, "") : roh;
  if (FREEMAIL.has(domain) || domain.endsWith(".invalid") || domain.endsWith(".local") || /(^|\.)(example|test)\.[a-z]+$/.test(domain)) return null;
  return domain;
}

/** Webseitenquelle der Reihe nach: Adresse am Vertriebskontakt, dann E-Mail des Kunden, dann des Vertriebskontakts. */
export function webseitenQuelle(q: { kontaktUrl?: string | null; kundenEmails?: (string | null | undefined)[]; kontaktEmail?: string | null }): string | null {
  const url = (q.kontaktUrl ?? "").trim();
  if (url) return url;
  for (const e of q.kundenEmails ?? []) {
    const d = webseiteAusEmail(e);
    if (d) return d;
  }
  return webseiteAusEmail(q.kontaktEmail);
}

type Web = Record<string, unknown>;
const alsObjekt = (v: unknown): Web => (v && typeof v === "object" && !Array.isArray(v) ? (v as Web) : {});
const httpUrl = (v: unknown) => typeof v === "string" && /^https?:\/\//i.test(v);

/** Automatischer Versuch nötig? Nur ohne Impressum-Adresse und nur, wenn noch keiner lief. */
export const autoVersuchNoetig = (websiteInfo: unknown) => {
  const w = alsObjekt(websiteInfo);
  return !httpUrl(w.impressumUrl) && !w.autoVersuchAt;
};

/** Gelesenes Impressum in websiteInfo übernehmen: gefundene Werte überschreiben, leere lassen das Vorhandene stehen. */
export function mitImpressum(alt: unknown, info: ImpressumInfo): Web {
  const neu = Object.fromEntries(Object.entries(info).filter(([, v]) => v !== null && v !== undefined && !(Array.isArray(v) && !v.length)));
  const w = { ...alsObjekt(alt), ...neu };
  if (info.impressumUrl) delete w.error;
  return w;
}

/** readImpressum mit Frist; null = nicht rechtzeitig fertig. */
async function mitFrist<T>(p: Promise<T>, ms: number): Promise<T | null> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const frist = new Promise<null>((r) => (t = setTimeout(() => r(null), ms)));
  try {
    return await Promise.race([p, frist]);
  } finally {
    clearTimeout(t);
  }
}

export type AutoDeps = { lesen?: typeof readImpressum; fristMs?: number; now?: Date };

/**
 * Beim Öffnen der Einrichtung: einmal versuchen, das Impressum zu ziehen. Merker zuerst (auch bei Abbruch oder Fehler
 * kein zweiter Versuch). Ist der Abruf nach der Frist noch nicht fertig, wird das Ergebnis später nachgetragen.
 */
export async function impressumAutomatisch(customerId: string, deps: AutoDeps = {}): Promise<"gefunden" | "nicht_gefunden" | "keine_quelle" | "schon_versucht" | "spaeter"> {
  const ob = await prisma.onboarding.findUnique({ where: { customerId }, select: { id: true, websiteInfo: true } });
  if (!ob || !autoVersuchNoetig(ob.websiteInfo)) return "schon_versucht";
  const [kontakt, users] = await Promise.all([
    prisma.salesContact.findUnique({ where: { customerId }, select: { url: true, email: true } }).catch(() => null),
    prisma.user.findMany({ where: { customerId, role: "BUYER" }, orderBy: { createdAt: "asc" }, select: { email: true } }).catch(() => []),
  ]);
  const quelle = webseitenQuelle({ kontaktUrl: kontakt?.url, kundenEmails: users.map((u) => u.email), kontaktEmail: kontakt?.email });
  const at = (deps.now ?? new Date()).toISOString();
  const basis = { ...alsObjekt(ob.websiteInfo), autoVersuchAt: at, autoQuelle: quelle };
  await prisma.onboarding.update({ where: { id: ob.id }, data: { websiteInfo: basis } });
  if (!quelle) return "keine_quelle";
  const speichern = async (info: ImpressumInfo) => {
    if (!info.impressumUrl) return "nicht_gefunden" as const;
    const jetzt = await prisma.onboarding.findUnique({ where: { id: ob.id }, select: { websiteInfo: true } });
    // Hat der Vermittler inzwischen selbst eine Adresse eingetragen, gilt seine
    if (httpUrl(alsObjekt(jetzt?.websiteInfo).impressumUrl)) return "gefunden" as const;
    await prisma.onboarding.update({ where: { id: ob.id }, data: { websiteInfo: mitImpressum(jetzt?.websiteInfo ?? basis, info) as object } });
    await (await import("@/lib/impressum-fehlt")).impressumFehltErledigt(customerId).catch(() => undefined);
    return "gefunden" as const;
  };
  const abruf = (deps.lesen ?? readImpressum)(quelle).then(speichern);
  abruf.catch((err) => reportError(err, "impressum-auto", { customer: customerId }));
  const r = await mitFrist(abruf, deps.fristMs ?? 8000).catch(() => "nicht_gefunden" as const);
  return r ?? "spaeter";
}

/**
 * Eingabe „Wie lautet Ihre Webseite?“: dort das Impressum suchen. Gefunden: Impressum-Adresse und gelesene Angaben in
 * websiteInfo (füllen die folgenden Fragen vor). Nicht gefunden: null, dann gilt die Eingabe wie bisher.
 */
export async function impressumVonWebseite(customerId: string, eingabe: string, deps: AutoDeps = {}): Promise<string | null> {
  const info = await mitFrist((deps.lesen ?? readImpressum)(eingabe), deps.fristMs ?? 15000).catch(() => null);
  if (!info?.impressumUrl) return null;
  const ob = await prisma.onboarding.findUnique({ where: { customerId }, select: { id: true, websiteInfo: true } });
  if (!ob) return null;
  await prisma.onboarding.update({ where: { id: ob.id }, data: { websiteInfo: { ...mitImpressum(ob.websiteInfo, info), autoVersuchAt: alsObjekt(ob.websiteInfo).autoVersuchAt ?? (deps.now ?? new Date()).toISOString() } as object } });
  await (await import("@/lib/impressum-fehlt")).impressumFehltErledigt(customerId).catch(() => undefined);
  return info.impressumUrl;
}
