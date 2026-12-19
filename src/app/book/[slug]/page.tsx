import { bestaetigungSatz } from "@/lib/termin-ersatz";
import { redirect } from "next/navigation";
import Link from "next/link";
import { LeadLegalFooter } from "@/components/lead-legal-footer";
import { a, asAnsprache, type Ansprache } from "@/lib/ansprache";
import { CheckCircle2, Clock, Mail, MapPin, MessageCircle, Phone, Video } from "lucide-react";
import { agenturOrt, loadTerminFormate } from "@/lib/termin-formate-server";
import { TERMIN_FORMATE_STANDARD } from "@/lib/termin-formate";
import { kontaktWege, vermittlerKontakt, type VermittlerKontakt } from "@/lib/buchung-ohne-kalender";
import { buttonClass } from "@/components/ui";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { KalenderKnopf, kalenderAlternative } from "@/components/add-to-calendar";
import { headers } from "next/headers";
import { VorabFragen } from "./vorab-fragen";
import { ABSCHLUSS_WA_KNOPF, abschlussDankOhne, abschlussWaSatz, bestaetigungAnText, fragenTitel, policeSchritt, terminStehtText } from "@/lib/termin-strecke-texte";
import { PhoneField } from "@/components/phone-field";
import { SubmitButton } from "@/components/submit-button";
import { bookingDurationMin, suggestSlots, type Slot } from "@/lib/calendar";
import { bookPublicAction } from "./actions";
import { Gezeigt } from "./gezeigt";
import { WaWeiterBlock } from "./wa-weiter";
import { randomUUID } from "node:crypto";
import { variante, type Variante } from "@/lib/experimente";
import { nowMs } from "@/lib/now";
import { erinnerungOptin, gesundheitInText, minderjaehrig, policenNotAus } from "@/lib/policen/regeln";
import { dankeKennung, istVonFormular, nummerAusToken } from "@/lib/buchung-formular";
import { anbieterAnzeigeName } from "@/lib/erstinformation-shared";

// Öffentliche Buchungsseite je Kunde — z. B. als „Custom"-Scheduling-Link im
// Meta-Leadformular. Zeigt echte freie Zeiten aus dem Google-Kalender.
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Termin buchen",
  robots: { index: false, follow: false },
};

const TZ = "Europe/Berlin";
const PRIVACY_URL =
  process.env.BOOKING_PRIVACY_URL ?? "https://performancegrowth.de/datenschutz";

// Fehlertexte je Ansprache des Beraters (Ole, 14.11.2026: Standard Sie)
function errorsFor(an: Ansprache): Record<string, string> {
  return {
    slot: a(an, "Bitte wähle eine Uhrzeit aus.", "Bitte wählen Sie eine Uhrzeit aus."),
    name: a(an, "Bitte gib deinen Namen an.", "Bitte geben Sie Ihren Namen an."),
    phone: a(an, "Bitte gib eine gültige Telefonnummer an.", "Bitte geben Sie eine gültige Telefonnummer an."),
    email: a(an, "Bitte gib eine gültige E-Mail-Adresse an.", "Bitte geben Sie eine gültige E-Mail-Adresse an."),
    consent: a(an, "Bitte bestätige die Datenschutzhinweise.", "Bitte bestätigen Sie die Datenschutzhinweise."),
    taken: a(an, "Diese Uhrzeit ist leider gerade vergeben worden. Bitte wähle eine andere.", "Diese Uhrzeit ist leider gerade vergeben worden. Bitte wählen Sie eine andere."),
    schon: a(an, "Du hast schon einen Termin. Möchtest du ihn verschieben? Nutze dafür den Link aus deiner Bestätigung.", "Sie haben schon einen Termin. Möchten Sie ihn verschieben? Nutzen Sie dafür den Link aus Ihrer Bestätigung."),
    busy: a(an, "Gerade gehen sehr viele Buchungen ein. Bitte versuche es in ein paar Minuten erneut.", "Gerade gehen sehr viele Buchungen ein. Bitte versuchen Sie es in ein paar Minuten erneut."),
    unavailable: "Die Online-Buchung ist aktuell nicht verfügbar.",
    invalid: "Die Buchung konnte nicht verarbeitet werden.",
    error: a(an, "Etwas ist schiefgelaufen. Bitte versuche es erneut.", "Etwas ist schiefgelaufen. Bitte versuchen Sie es erneut."),
    // Nur-Handynummer nach dem Leadformular ohne passende Anfrage (lib/buchung-formular.ts): normale Felder ergänzen
    angaben: a(an, "Bitte ergänze noch Name und E-Mail, deine Uhrzeit ist vorgemerkt.", "Bitte ergänzen Sie noch Name und E-Mail, Ihre Uhrzeit ist vorgemerkt."),
  };
}

function fmt(d: Date, opts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("de-DE", { timeZone: TZ, ...opts }).format(d);
}

function groupByDay(slots: Slot[]): { label: string; slots: Slot[] }[] {
  const map = new Map<string, Slot[]>();
  for (const s of slots) {
    const label = fmt(new Date(s.start), {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    map.set(label, [...(map.get(label) ?? []), s]);
  }
  return [...map.entries()].map(([label, slots]) => ({ label, slots }));
}

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    ok?: string; a?: string; dup?: string; err?: string; lead?: string; t?: string; c?: string; kc?: string; bk?: string;
    // Vom Dankeseiten-Knopf des Leadformulars (lib/buchung-formular.ts): von=formular, dk = Fassung der Dankeseite,
    // voll = normale Felder (kein Treffer), s/m = gewählte Uhrzeit und Gesprächsart, pk = eingetippte Nummer (verschlüsselt)
    von?: string; dk?: string; voll?: string; s?: string; m?: string; pk?: string;
  }>;
};

export default async function BookingPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;

  const conn = await prisma.calendarConnection.findUnique({
    where: { bookingSlug: slug },
    select: {
      customerId: true,
      status: true,
      customer: { select: { name: true, leadAddress: true, onboarding: { select: { websiteInfo: true } }, erstinformation: { select: { firma: true, name: true } } } },
    },
  });
  // Früherer Kurzname (Link geändert, Ole 17.11.2026): auf den aktuellen weiterleiten, Parameter bleiben
  if (!conn) {
    const { aktuellerSlugFuer } = await import("@/lib/calendar/buchungslink");
    const neu = await aktuellerSlugFuer(slug);
    if (neu) {
      const q = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string")).toString();
      const { bookingPageUrl } = await import("@/lib/public-url");
      const ziel = bookingPageUrl(neu) ?? `/book/${neu}`;
      redirect(q ? `${ziel}?${q}` : ziel);
    }
  }
  // Datenschutzhinweis des Beraters (verantwortlich für die Termindaten),
  // sonst der allgemeine Link.
  const customerPrivacy = (conn?.customer.onboarding?.websiteInfo as { privacyUrl?: string | null } | null)?.privacyUrl;
  // Ohne eigene URL: Datenschutzhinweise im Namen des Vermittlers (Ole, 20.11.2026), nicht unsere Erklärung
  const privacyUrl =
    customerPrivacy && /^https?:\/\//.test(customerPrivacy)
      ? customerPrivacy
      : conn?.customerId
        ? await import("@/lib/erstinformation").then((m) => m.datenschutzUrlFor(conn.customerId)).then((u) => u ?? PRIVACY_URL).catch(() => PRIVACY_URL)
        : PRIVACY_URL;

  // Berater bucht für einen Lead (Rückrufliste): Kontaktdaten vorbelegen —
  // nur für den eingeloggten Kunden selbst, keine Daten in der URL.
  let prefill: { name: string; email: string; phone: string } | null = null;
  if (sp.lead && conn) {
    const session = await getCurrentSession();
    // Kunde selbst oder Admin (z. B. in „Als Kunde ansehen").
    if (
      session &&
      (session.role === "ADMIN" || (session.role === "BUYER" && session.customerId === conn.customerId))
    ) {
      const l = await prisma.lead.findFirst({
        where: { id: sp.lead, customerId: conn.customerId },
        select: { name: true, email: true, phone: true },
      });
      if (l) prefill = { name: l.name ?? "", email: l.email ?? "", phone: l.phone ?? "" };
    }
  }

  // Lead-Kontext aus der Mail-Strecke („Andere Zeit“, lib/mail-strecke): Name und E-Mail vorbelegt, Telefon freiwillig
  let streckeT: string | null = null;
  if (sp.t && conn) {
    const { pruefeStreckenToken } = await import("@/lib/mail-strecke/token");
    const sid = pruefeStreckenToken(sp.t);
    const s = sid ? await prisma.leadMailStrecke.findUnique({ where: { id: sid }, select: { customerId: true, lead: { select: { name: true, email: true, phone: true, erasedAt: true } } } }) : null;
    if (s && s.customerId === conn.customerId && !s.lead.erasedAt) {
      streckeT = sp.t;
      prefill = { name: s.lead.name ?? "", email: s.lead.email ?? "", phone: s.lead.phone ?? "" };
    }
  }

  // Lead-Kontext aus dem WhatsApp-Chat (Buchungslink nach dem 2. „Andere Zeit“, lib/whatsapp/buchungslink.ts): Name und
  // E-Mail vorbelegt, die Nummer ist die des Chats (kein Feld, die Buchung landet im selben Chat)
  let chatT: string | null = null;
  if (sp.c && conn && !streckeT) {
    const { pruefeChatBuchungToken } = await import("@/lib/whatsapp/buchungslink");
    const cid = pruefeChatBuchungToken(sp.c);
    const c = cid
      ? await prisma.conversation.findUnique({ where: { id: cid }, select: { customerId: true, contactName: true, contactEmail: true, contactPhone: true, lead: { select: { name: true, email: true, erasedAt: true } } } })
      : null;
    if (c && c.customerId === conn.customerId && !c.lead?.erasedAt) {
      chatT = sp.c;
      prefill = { name: c.lead?.name ?? c.contactName ?? "", email: c.lead?.email ?? c.contactEmail ?? "", phone: c.contactPhone };
    }
  }

  if (!conn) {
    return (
      <Shell>
        <h1 className="text-xl font-bold">Online-Buchung nicht verfügbar</h1>
        <p className="mt-2 text-sm text-[color:var(--muted)]">
          Dieser Buchungslink ist ungültig oder derzeit deaktiviert.
        </p>
      </Shell>
    );
  }
  // Kalender getrennt (Usability-Check 18.11.2026): wie auf /termin ein Weg zum Termin statt einer Sackgasse
  if (conn.status !== "connected") {
    const an0 = asAnsprache(conn.customer.leadAddress);
    return (
      <Shell customerId={conn.customerId}>
        <h1 className="text-xl font-bold">Online-Buchung gerade nicht verfügbar</h1>
        <OhneKalender an={an0} kontakt={await vermittlerKontakt(conn.customerId)} />
      </Shell>
    );
  }

  // Nicht der interne Kundenname („Allianz Max Berger“), sondern die Firma aus der Erstinformation (Usability-Check 25.11.2026)
  const advisor = anbieterAnzeigeName(conn.customer.erstinformation, conn.customer.name);
  const an = asAnsprache(conn.customer.leadAddress);

  // ── Bestätigung ───────────────────────────────────────────────────────
  if (sp.ok && sp.a) {
    const appt = await prisma.appointment.findFirst({
      where: { id: sp.a, customerId: conn.customerId },
      select: { id: true, leadId: true, conversationId: true, status: true, startsAt: true, endsAt: true, mode: true, ort: true, meetUrl: true, manageToken: true, komplettcheck: true, createdAt: true, einladungAt: true, zugesagtAt: true },
    });
    if (appt) {
      // Kanäle der Bestätigung, die wirklich gehen, und abweichende Handynummer (Ole, 19.12.2026, Fall Barg)
      const kanaele = await import("@/lib/termin-ersatz-server")
        .then((m) => m.bestaetigungsKanaele(appt))
        .catch(() => ({ whatsapp: true, email: true, sms: false, nummer: null as string | null, telefon: null as string | null, mail: null as string | null }));
      // Komplettcheck direkt nach der Buchung (Ole, 19.11.2026): wer über die Seite bucht, wurde bisher nicht gefragt.
      // Nur einmal, nur solange offen, nicht für den Vermittler selbst (Rückrufliste).
      const kommend = appt.status === "booked" && appt.startsAt.getTime() > nowMs() && !!appt.manageToken && !sp.lead;
      const kcOffen = kommend && appt.komplettcheck === null;
      // Berater als Person (Ole, 19.12.2026): „Ihr Termin steht: … mit Herrn Schmidt.“
      const { komplettcheckFrage, istFamilie, formularAus, vermittlerName } = await import("@/lib/whatsapp/gespraech");
      const { ansprechpartner } = await import("@/lib/lead-anrede");
      const lead = appt.leadId ? await prisma.lead.findUnique({ where: { id: appt.leadId }, select: { formData: true, name: true, needData: true, source: true } }) : null;
      const who = await ansprechpartner({ customerId: conn.customerId, leadId: appt.leadId, phone: null, name: lead?.name ?? null });
      const person = vermittlerName(an, { name: who.vermittler.name, anrede: who.vermittler.anrede, fallback: who.advisor || advisor });
      let kcFrage: string | null = null;
      if (kcOffen) {
        const v = await variante("komplettcheck_text", appt.leadId ?? appt.conversationId ?? appt.id);
        kcFrage = komplettcheckFrage(an, person, istFamilie(formularAus(lead?.formData), lead?.needData), v, lead?.source).replace(/^Danke! /, "");
      }
      // Fragen zur Angebotsberechnung (Ole, 19.12.2026, Auftrag 2): gleiche Fragen wie im Chat, nur was fehlt. Ersetzt
      // „Weiter auf WhatsApp“ als Hauptweg; ohne Fragen für das Produkt (z. B. Tierkranken, Zahn, PKV) bleibt der Block.
      // Ohne Chat (Lead ohne WhatsApp, Ole 19.12.2026): gleiche Fragen, gespeichert am Lead und am Termin (conv leer).
      // Ohne bekanntes Produkt (allgemeiner Terminlink): zuerst „Worum geht es?“ mit den Produkten der Agentur.
      const conv = appt.conversationId ?? "";
      const vorab =
        kommend && (conv || appt.leadId)
          ? await import("@/lib/whatsapp/termin-strecke")
              .then(async (m) => {
                if ((await m.vorbereitungStand(conv, appt.id)).antwort) return null;
                const st = await m.seitenStand(conv, appt.id);
                if (st && !st.rest && st.fragen.length) {
                  await m.seitenGezeigt(conv, appt.id, st.offenHaupt);
                  return { st, dank: m.seitenDank(st.k, appt.startsAt), worum: null };
                }
                if (st?.rest || !(await m.worumOffen(conv, appt.id))) return null;
                const k = await m.seitenKontext(conv, appt.id);
                const produkte = k ? await import("@/lib/worum-produkte").then((w) => w.worumProdukte(conn.customerId)) : [];
                if (!k || !produkte.length) return null;
                await m.worumGezeigt(conv, appt.id, produkte.length);
                return { st: { fragen: [], offenHaupt: 0 }, dank: m.seitenDank(k, appt.startsAt), worum: { produkte } };
              })
              .catch(() => null)
          : null;
      // „Weiter auf WhatsApp“ (Ole, 26.11.2026) nur noch ohne Fragen auf der Seite
      const waWeiter =
        kommend && !kcOffen && !vorab ? await import("@/lib/whatsapp/buchung-whatsapp").then((m) => m.waWeiterMoeglich({ ...appt, customerId: conn.customerId })).catch(() => false) : false;
      // Splittest wa_weiter_knopf (Ole, 26.11.2026, lib/experimente.ts): Zuteilung nur, wenn der Block erscheint; Einheit
      // wie beim Komplettcheck (Lead, sonst Chat, sonst Termin). Ziel wa_weiter_klick zählt die Klick-Route
      // (lib/whatsapp/buchung-whatsapp.ts waWeiterKlick mit Lead-, Chat- und Termin-ID).
      const waZeigen = waWeiter;
      const waV: Variante = waZeigen ? await variante("wa_weiter_knopf", appt.leadId ?? appt.conversationId ?? appt.id) : "a";
      const waHref = `/book/manage/${appt.manageToken}/whatsapp`;
      // Fassung b am Rechner: QR-Code mit der absoluten Klick-Route (gezählt wie der Knopf); ohne Adresse Hinweis statt Code
      const waQr =
        waZeigen && waV === "b"
          ? await import("@/lib/public-url")
              .then((m) => m.publicBaseOrNull())
              .then((base) => (base ? import("qrcode").then((q) => q.default.toDataURL(`${base}${waHref}`, { margin: 1, width: 176 })) : null))
              .catch(() => null)
          : null;
      const waBlock = waZeigen ? <WaWeiterBlock an={an} variante={waV} person={person.nom} href={waHref} komplettcheck={appt.komplettcheck === true} qr={waQr} /> : null;
      // Termin-Updates und Police per WhatsApp am Ende (nur mit WhatsApp-Nummer des Vermittlers, nicht für den Vermittler selbst)
      const waNummer = kommend ? await import("@/lib/whatsapp/buchung-whatsapp").then((m) => m.vermittlerWaNummer(conn.customerId)).catch(() => null) : null;
      const steht = terminStehtText(an, { startsAt: appt.startsAt, beraterDat: person.dat });
      const android = /android/i.test((await headers()).get("user-agent") ?? "");
      // „Die Bestätigung geht an +49 … und an …“: nur Kanäle, die wirklich gehen (Ersatzkette); Nur-Handynummer-Buchung ohne Adresse
      const bestaetigungAn =
        bestaetigungAnText(an, {
          nummer: kanaele.telefon,
          mail: kanaele.mail,
          nummerGeht: kanaele.whatsapp || kanaele.sms,
          mailGeht: kanaele.email,
          mailAusAnfrage: istVonFormular(sp.von),
          video: appt.mode === "video" && !!appt.meetUrl,
        }) ?? bestaetigungSatz(an, { mode: appt.mode, ort: appt.ort, kanaele, nummer: kanaele.nummer });
      // Erfolgsseite als Schrittfolge (Ole, 19.12.2026): Fragen, Komplettcheck allein, Police allein, schlanker Abschluss.
      // Police per WhatsApp nur mit WhatsApp der Agentur und nach den Regeln des Policen-Moduls (kein Unfall, keine
      // Gesundheitsprodukte, nicht bei Minderjährigen, Notschalter); schon erledigt (geschickt bzw. „Später“): weglassen.
      const produktText = lead?.source ?? "";
      const policeErledigt = waNummer
        ? await import("@/lib/whatsapp/termin-strecke").then((m) => m.schrittErledigt(conv, appt.id, ["wa_police_klick", "seite_police_spaeter"])).catch(() => true)
        : true;
      const policeMoeglich =
        !!waNummer && kommend && !policeErledigt && !policenNotAus() && !/unfall/i.test(produktText) && !gesundheitInText(produktText) && !minderjaehrig(lead?.formData);
      const policeTexte = policeMoeglich
        ? { href: `${waHref}?art=police`, einzeln: policeSchritt(an, person.dat, false), mehrere: policeSchritt(an, person.dat, true) }
        : null;
      // „Weiter auf WhatsApp“ (Splittest wa_weiter_knopf) bleibt, wo er erscheint; dann ohne zweiten WhatsApp-Knopf
      const waUpdates = waNummer && !waBlock ? `${waHref}?art=updates` : null;
      // Zusage nach dem Komplettcheck (Ole, 20.12.2026, lib/termin-zusage.ts): nur einmal (schon zugesagt: weglassen).
      // „Dein Angebot“ nur, wenn es für das Produkt Fragen zur Angebotsberechnung gibt, sonst „dein Termin“. Kalender hier
      // ruhig anbieten, solange der Lead ihn nicht eingetragen hat (Klick gemessen); im Abschluss dann nicht noch einmal.
      const zusage =
        kommend && appt.manageToken && !appt.zugesagtAt
          ? await (async () => {
              const z = await import("@/lib/termin-zusage");
              const angebot = conv || appt.leadId ? await import("@/lib/termin-zusage-server").then((m) => m.angebotUeblich(conv, appt.id)).catch(() => false) : false;
              const eingetragen =
                conv || appt.leadId ? await import("@/lib/whatsapp/termin-strecke").then((m) => m.schrittErledigt(conv, appt.id, ["kalender_klick"])).catch(() => false) : false;
              const { terminDauerMin } = await import("@/lib/termin-strecke-server");
              const now = new Date(nowMs());
              const t = z.zusageTexte(an, { startsAt: appt.startsAt, now, beraterNom: person.nom, dauerMin: terminDauerMin(appt), angebot });
              const o = z.zusageOrtTexte(an);
              return {
                ...t,
                initialen: z.initialen(who.vermittler.name || who.advisor || person.nom) || "?",
                ortFrage: o.frage,
                ortBestaetigt: o.bestaetigt,
                verschiebenHref: `/book/manage/${appt.manageToken}`,
                kalender: eingetragen ? null : <KalenderKnopf token={appt.manageToken!} android={android} art="secondary" text="In meinen Kalender" messen ohneAlternative className="mt-2" />,
                mode: appt.mode,
                dank: z.abschlussNachZusage(appt.startsAt, now),
              };
            })().catch(() => null)
          : null;
      const abschlussMit = (kalender: boolean) => (
        <div data-abschluss>
          {waUpdates ? (
            <div data-abschluss-wa>
              <a href={waUpdates} className={buttonClass("primary", "md", "h-auto min-h-[52px] w-full whitespace-normal py-3 text-base font-semibold")} data-vorab-updates>
                <MessageCircle className="h-5 w-5 shrink-0" aria-hidden /> {ABSCHLUSS_WA_KNOPF}
              </a>
              <p className="mt-2 text-center text-sm text-[color:var(--muted)]">{abschlussWaSatz(an, appt.mode)}</p>
            </div>
          ) : null}
          {waBlock}
          {appt.manageToken && kalender ? (
            <KalenderKnopf token={appt.manageToken} android={android} art={waUpdates || waBlock ? "secondary" : "primary"} text="In meinen Kalender" messen ohneAlternative className="mt-3" />
          ) : null}
          <div className="mt-6 border-t border-[color:var(--border)] pt-4 text-center text-xs leading-relaxed text-[color:var(--muted)]">
            <p data-bestaetigung-kanaele>
              {appt.mode === "phone" ? `${a(an, `${person.nom} ruft dich zur vereinbarten Zeit an.`, `${person.nom} ruft Sie zur vereinbarten Zeit an.`)} ` : ""}
              {appt.mode === "onsite" && appt.ort ? `Adresse: ${appt.ort}. ` : ""}
              {bestaetigungAn}
            </p>
            {appt.manageToken ? (
              <p className="mt-1 flex flex-wrap justify-center gap-x-5">
                <a href={kalenderAlternative(appt.manageToken, android).href} target={android ? undefined : "_blank"} rel="noreferrer" className="inline-block py-2 underline">
                  {kalenderAlternative(appt.manageToken, android).text}
                </a>
                <Link href={`/book/manage/${appt.manageToken}`} className="inline-block py-2 underline">
                  Termin verschieben oder absagen
                </Link>
              </p>
            ) : null}
          </div>
        </div>
      );
      const abschluss = abschlussMit(true);
      return (
        <Shell customerId={conn?.customerId}>
          {sp.dup ? (
            <p className="mb-2 text-sm font-medium text-[color:var(--muted)]">{a(an, "Du hast bereits einen Termin.", "Sie haben bereits einen Termin.")}</p>
          ) : null}
          <p className="flex items-start gap-2 text-[15px] font-semibold leading-snug" data-termin-steht>
            <CheckCircle2 className="mt-px h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
            <span>{steht.titel}</span>
          </p>
          {kommend && appt.manageToken ? (
            <VorabFragen
              token={appt.manageToken}
              titel={fragenTitel(an, person.nom)}
              dank={vorab?.dank ?? abschlussDankOhne(an, person.nom)}
              dankOhne={abschlussDankOhne(an, person.nom)}
              fragen={vorab?.st.fragen ?? []}
              offenHaupt={vorab?.st.offenHaupt ?? 0}
              du={an === "du"}
              worum={vorab?.worum ?? null}
              komplettcheck={kcFrage}
              police={policeTexte}
              zusage={zusage}
              abschluss={abschluss}
              abschlussOhneKalender={zusage?.kalender ? abschlussMit(false) : undefined}
            />
          ) : (
            <div className="mt-6">{abschluss}</div>
          )}
        </Shell>
      );
    }
  }

  // ── Buchungsformular ──────────────────────────────────────────────────
  let slots: Slot[] = [];
  // Termindauer aus „Mein Kalender“ (15/30/45/60 Min.)
  const durationMin = await bookingDurationMin(conn.customerId).catch(() => 30);
  // Video immer zuerst, empfohlen und vorgewählt (Ole, 20.11.2026); Telefon nur, wenn der Vermittler es freigegeben hat
  const formate = await loadTerminFormate(conn.customerId).catch(() => TERMIN_FORMATE_STANDARD);
  const telefonErlaubt = formate.telefon;
  // „In der Agentur“ (Ole, 20.11.2026): nur freigegeben und mit Anschrift aus den Anbieterangaben
  const agenturAdresse = formate.vorOrt ? await agenturOrt(conn.customerId).catch(() => null) : null;
  const optionen = [
    { v: "video", label: "Videocall", Icon: Video, empfohlen: true },
    ...(telefonErlaubt ? [{ v: "phone", label: "Telefon", Icon: Phone, empfohlen: false }] : []),
    ...(agenturAdresse ? [{ v: "onsite", label: "In der Agentur", Icon: MapPin, empfohlen: false }] : []),
  ];
  const mitAuswahl = optionen.length > 1;
  try {
    slots = await suggestSlots(
      conn.customerId,
      durationMin,
      24,
      // Leads buchen nur zu den Lead-Zeiten des Vertreters (Mein Kalender).
      "lead",
      14,
    );
  } catch (err) {
    console.error("[booking page] slots", err);
  }
  const days = groupByDay(slots);
  const action = bookPublicAction.bind(null, slug);
  // Splittest buchungsseite_kompakt (lib/experimente.ts): je Aufruf eine zufällige ID, kein Cookie und kein Bezug zur
  // Person; gezählt wird erst, wenn die Seite im Browser angezeigt wurde (Gezeigt). Nicht bei Buchung durch den Vermittler.
  const aufruf = prefill && !streckeT && !chatT ? null : randomUUID();
  const v: Variante = aufruf ? await variante("buchungsseite_kompakt", aufruf, { merken: false }) : "a";
  const kompakt = v === "b";
  const nah = kompakt ? days.slice(0, NAH_TAGE) : days;
  const spaeter = kompakt ? days.slice(NAH_TAGE) : [];
  // Häkchen Erinnerung zur Terminvorbereitung (Policen, Rechtsprüfung A8): nur wenn der Lead selbst bucht. Nicht bei
  // Buchung durch den Vermittler (dessen Haken wäre keine Einwilligung des Leads) und nicht aus der Mail-Strecke (Telefon
  // dort nur für einen Anruf). Splittest buchung_erinnerung (lib/experimente.ts): eigene zufällige ID je Aufruf,
  // Zuteilung erst bei der Buchung (actions.ts).
  // Aus dem WhatsApp-Chat (chatT) bucht der Lead selbst mit seiner WhatsApp-Nummer: Häkchen wie ohne Vorbelegung.
  const erinnerungAufruf = prefill && !chatT ? null : randomUUID();
  const erinnerungFassung: Variante = erinnerungAufruf ? await variante("buchung_erinnerung", erinnerungAufruf, { merken: false }) : "a";
  // Vom Dankeseiten-Knopf des Leadformulars (Ole, 22.11.2026): nur die Handynummer abfragen, Name und E-Mail nimmt der
  // Server aus der gerade abgeschickten Anfrage (lib/buchung-formular.ts). Kein Treffer (voll=1): normale Felder, die
  // eingetippte Nummer, Uhrzeit und Gesprächsart bleiben. Nicht mit Vorbelegung aus Chat, Mail-Strecke oder Rückrufliste.
  const vonFormular = istVonFormular(sp.von) && !prefill && !streckeT && !chatT;
  const dk = vonFormular ? dankeKennung(sp.dk) : null;
  const nurHandy = vonFormular && sp.voll !== "1";
  const formularNummer = vonFormular && !nurHandy ? await nummerAusToken(sp.pk) : null;
  const gewaehlt = vonFormular && sp.s && slots.some((x) => x.start === sp.s) ? sp.s : null;
  const modusVorwahl = vonFormular && optionen.some((o) => o.v === sp.m) ? sp.m! : null;
  // Zeitstempel für die Bot-Falle (echte Menschen brauchen > 3 s).
  const renderedAt = nowMs();
  const ERRORS = errorsFor(an);
  const error = sp.err ? (ERRORS[sp.err] ?? ERRORS.error) : null;

  return (
    <Shell customerId={conn?.customerId}>
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[color:var(--brand-soft)] text-sm font-bold text-[color:var(--brand-dark)]">
          {advisor
            .replace(/^Allianz\s+/i, "")
            .split(/\s+/)
            .map((w) => w[0])
            .slice(0, 2)
            .join("")
            .toUpperCase()}
        </span>
        <div className="min-w-0">
          <div className="text-xs text-[color:var(--muted)]">Kostenloses Beratungsgespräch</div>
          {/* Gleicher Name wie in der Bestätigung und auf „Termin verwalten“ (16.11.2026); nur die Initialen ohne „Allianz“ */}
          <h1 className="text-lg font-semibold leading-tight tracking-tight">{advisor}</h1>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-xs text-[color:var(--muted)]">
        <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--surface-sunken)] px-2.5 py-1">
          <Clock className="h-3.5 w-3.5" /> {durationMin} Minuten
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--surface-sunken)] px-2.5 py-1">
          <Video className="h-3.5 w-3.5" /> {mitAuswahl ? ["Video", telefonErlaubt && "Telefon", agenturAdresse && "in der Agentur"].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " oder $1") : "Per Video, ohne App"}
        </span>
        {kompakt ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800" data-kostenlos>
            <CheckCircle2 className="h-3.5 w-3.5" /> Kostenlos und unverbindlich
          </span>
        ) : null}
      </div>

      {error ? (
        <div className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200">
          {error}
        </div>
      ) : null}

      {days.length === 0 ? (
        <div className="mt-6 rounded-xl bg-[color:var(--background)] p-4">
          <p className="text-sm font-medium">Gerade sind keine Zeiten online frei.</p>
          <OhneKalender an={an} kontakt={await vermittlerKontakt(conn.customerId)} />
        </div>
      ) : (
        <form action={action} className="mt-6 space-y-6" data-fassung={aufruf ? v : undefined}>
          {aufruf ? <input type="hidden" name="xv" value={aufruf} /> : null}
          {aufruf ? <Gezeigt aufruf={aufruf} /> : null}
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <StepNo n={1} /> {a(an, "Wähle eine Uhrzeit", "Wählen Sie eine Uhrzeit")}
            </h2>
            <Tage days={nah} gewaehlt={gewaehlt} />
            {spaeter.length ? (
              <details className="group mt-4" data-weitere-tage open={!!gewaehlt && spaeter.some((d) => d.slots.some((x) => x.start === gewaehlt))}>
                <summary className="cursor-pointer list-none rounded-[var(--radius-sm)] border border-dashed border-[color:var(--border)] py-2.5 text-center text-sm font-medium text-[color:var(--brand-dark)] group-open:hidden">
                  Weitere Tage anzeigen
                </summary>
                <div className="mt-1">
                  <Tage days={spaeter} gewaehlt={gewaehlt} />
                </div>
              </details>
            ) : null}
          </section>

          {mitAuswahl ? (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <StepNo n={2} /> {a(an, "Wie möchtest du sprechen?", "Wie möchten Sie sprechen?")}
              </h2>
              <div className={`grid gap-2 ${optionen.length === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"}`} data-gespraechsart>
                {optionen.map((o) => (
                  <label
                    key={o.v}
                    className="relative flex cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white py-3 text-sm font-semibold transition hover:border-[color:var(--brand)] has-checked:border-[color:var(--brand)] has-checked:bg-[color:var(--brand-soft)] has-checked:text-[color:var(--brand-dark)]"
                  >
                    {o.empfohlen ? (
                      <span className="absolute -top-2 right-2 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white" data-empfohlen>
                        Empfohlen
                      </span>
                    ) : null}
                    <o.Icon className="h-4 w-4" />
                    <input type="radio" name="mode" value={o.v} defaultChecked={modusVorwahl ? o.v === modusVorwahl : o.empfohlen} className="sr-only" />
                    {o.label}
                  </label>
                ))}
              </div>
              {agenturAdresse ? (
                <p className="mt-2 flex items-start gap-1.5 text-xs text-[color:var(--muted)]" data-agentur-adresse>
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Agentur: {agenturAdresse}
                </p>
              ) : null}
            </section>
          ) : (
            <input type="hidden" name="mode" value="video" />
          )}

          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <StepNo n={mitAuswahl ? 3 : 2} />{" "}
              {nurHandy ? a(an, "Deine Handynummer", "Ihre Handynummer") : a(an, "Deine Kontaktdaten", "Ihre Kontaktdaten")}
            </h2>
            {nurHandy ? (
              <p className="-mt-1 text-xs text-[color:var(--muted)]" data-nur-handy>
                {a(an, "Name und E-Mail nehmen wir aus deiner Anfrage.", "Name und E-Mail nehmen wir aus Ihrer Anfrage.")}
              </p>
            ) : (
              <>
                <Field name="name" label="Vor- und Nachname" autoComplete="name" defaultValue={prefill?.name} />
                <Field
                  name="email"
                  label="E-Mail-Adresse"
                  type="email"
                  autoComplete="email"
                  defaultValue={prefill?.email}
                />
              </>
            )}
            {vonFormular ? <input type="hidden" name="von" value="formular" /> : null}
            {dk ? <input type="hidden" name="dk" value={dk} /> : null}
            {vonFormular && !nurHandy ? <input type="hidden" name="voll" value="1" /> : null}
            {chatT ? (
              <input type="hidden" name="c" value={chatT} />
            ) : (
              <PhoneField
                name="phone"
                label={streckeT ? "Telefonnummer (freiwillig, nur für einen Anruf)" : nurHandy ? "Handynummer wie in der Anfrage" : "Handynummer (für WhatsApp/Anruf)"}
                required={!streckeT}
                defaultInternational={prefill?.phone ?? formularNummer ?? undefined}
              />
            )}
            {streckeT ? <input type="hidden" name="t" value={streckeT} /> : null}
            {/* Terminlink aus einer Bestandskampagne (lib/bestand/terminlink.ts): signiert, wird beim Buchen geprüft */}
            {sp.bk && /^[A-Za-z0-9_.-]{1,80}$/.test(sp.bk) ? <input type="hidden" name="bk" value={sp.bk} /> : null}
            {/* Bot-Falle: für Menschen unsichtbar. Bewusst ein Name, den
                Autofill/Passwortmanager nicht zuordnen (früher „website" →
                wurde von Passwortmanagern befüllt und blockierte echte Leads). */}
            <input
              type="text"
              name="zq_hp_field"
              tabIndex={-1}
              autoComplete="off"
              data-1p-ignore
              data-lpignore="true"
              data-form-type="other"
              aria-hidden="true"
              className="absolute -left-[9999px] h-0 w-0 opacity-0"
            />
            <input type="hidden" name="rendered_at" value={String(renderedAt)} />
            {kompakt ? <input type="hidden" name="datenschutz" value="hinweis" /> : (
            <label className="flex items-start gap-2 text-xs leading-relaxed text-[color:var(--muted)]">
              <input type="checkbox" name="consent" required className="mt-0.5" />
              <span>
                Ich bin einverstanden, dass meine Angaben zur Terminvereinbarung
                und Beratung verarbeitet werden. Hinweise in der{" "}
                <a
                  href={privacyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  Datenschutzhinweisen
                </a>
                .
              </span>
            </label>
            )}
            {/* Opt-in für Erinnerungen zur Terminvorbereitung (lib/policen, Rechtsprüfung A8), nicht vorausgewählt */}
            {erinnerungAufruf ? (
              <label
                className={
                  erinnerungFassung === "b"
                    ? "mt-3 flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border border-[color:var(--brand)] bg-[color:var(--brand-soft)] p-3 text-sm leading-relaxed"
                    : "mt-2 flex items-start gap-2 text-xs leading-relaxed text-[color:var(--muted)]"
                }
              >
                <input type="hidden" name="xe" value={erinnerungAufruf} />
                <input type="hidden" name="erinnerung_fassung" value={erinnerungFassung} />
                <input type="checkbox" name="erinnerung" className={erinnerungFassung === "b" ? "mt-0.5 h-5 w-5 shrink-0" : "mt-0.5"} data-erinnerung-optin data-fassung={erinnerungFassung} />
                <span>
                  <b className="text-[color:var(--foreground)]">{erinnerungOptin(erinnerungFassung, an).fett}</b> {erinnerungOptin(erinnerungFassung, an).rest}
                </span>
              </label>
            ) : null}
          </section>

          <SubmitButton
            pendingLabel="Wird gebucht …"
            className={buttonClass("primary", "md", "h-12 w-full text-base")}
          >
            {kompakt ? "Kostenlos Termin buchen" : "Termin verbindlich buchen"}
          </SubmitButton>
          {kompakt ? (
            <p className="-mt-3 text-center text-xs leading-relaxed text-[color:var(--muted)]" data-datenschutz-hinweis>
              {a(an, "Deine Angaben nutzen wir nur für den Termin und die Beratung.", "Ihre Angaben nutzen wir nur für den Termin und die Beratung.")}{" "}
              <a href={privacyUrl} target="_blank" rel="noopener noreferrer" className="underline">
                Datenschutz
              </a>
            </p>
          ) : null}
        </form>
      )}
    </Shell>
  );
}

/** Fassung b der Buchungsseite: so viele Tage sofort sichtbar, der Rest hinter „Weitere Tage anzeigen“. */
const NAH_TAGE = 3;

/** Freie Zeiten je Tag als Auswahl (eine Gruppe „start“ über alle Tage). */
function Tage({ days, gewaehlt }: { days: { label: string; slots: Slot[] }[]; gewaehlt?: string | null }) {
  return (
    <div className="space-y-4">
      {days.map((day) => (
        <div key={day.label}>
          <div className="mb-1.5 text-xs font-medium text-[color:var(--muted)]">{day.label}</div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {day.slots.map((s) => (
              <label
                key={s.start}
                className="cursor-pointer rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white py-2.5 text-center text-sm font-semibold tabular-nums transition hover:border-[color:var(--brand)] has-checked:border-[color:var(--brand)] has-checked:bg-[color:var(--brand)] has-checked:text-white"
              >
                <input type="radio" name="start" value={s.start} required defaultChecked={s.start === gewaehlt} className="sr-only" />
                {fmt(new Date(s.start), { hour: "2-digit", minute: "2-digit" })}
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Ohne Kalender bzw. ohne freie Zeiten: Rückruf per E-Mail anfragen oder anrufen (lib/buchung-ohne-kalender.ts). */
function OhneKalender({ an, kontakt }: { an: Ansprache; kontakt: VermittlerKontakt }) {
  const { text, wege } = kontaktWege(kontakt, an);
  return (
    <div data-ohne-kalender>
      <p className="mt-2 text-sm text-[color:var(--muted)]">{text}</p>
      {wege.length ? (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {wege.map((w, i) => (
            <a key={w.art} href={w.href} className={buttonClass(i === 0 ? "primary" : "secondary", "md", "h-11 w-full sm:w-auto")} data-kontakt-weg={w.art}>
              {w.art === "anrufen" ? <Phone className="h-4 w-4" /> : <Mail className="h-4 w-4" />} {w.label}
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Shell({ children, customerId }: { children: React.ReactNode; customerId?: string | null }) {
  return (
    <>
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-6 sm:py-10">
        <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-5 shadow-[var(--shadow-md)] sm:p-7">
          {children}
        </div>
      </main>
      <LeadLegalFooter customerId={customerId} />
    </>
  );
}

function Field({
  name,
  label,
  type = "text",
  autoComplete,
  defaultValue,
}: {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  defaultValue?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-[color:var(--muted)]">
        {label}
      </span>
      <input
        name={name}
        type={type}
        required
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        className="w-full rounded-[var(--radius-sm)] border border-[color:var(--border)] px-3 py-2.5 text-base transition focus:border-[color:var(--brand)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand)]/15"
      />
    </label>
  );
}

function StepNo({ n }: { n: number }) {
  return (
    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[color:var(--foreground)] text-xs font-bold text-white">
      {n}
    </span>
  );
}
