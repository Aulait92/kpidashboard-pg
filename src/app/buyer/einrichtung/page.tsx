import { istNurLeadsKonto } from "@/lib/nur-leads";
import { ProvisionZeilen, type ProvisionZeile } from "./provision-zeilen";
import { redirect } from "next/navigation";
import { gesundheitFreigegeben } from "@/lib/policen/regeln";
import { PolicenFreischaltungKarte } from "@/components/policen-freischaltung-karte";
import { isNewUi } from "@/lib/new-ui";
import { HilfeChatButton } from "@/components/hilfe-chat";
import { ArrowLeft, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronRight, KeyRound, Mail, MessageCircle, Phone, PlayCircle, Rocket, Video } from "lucide-react";
import { PageHeader } from "@/components/buyer-shell";
import { MicrosoftAdminConsent } from "@/components/microsoft-admin-consent";
import { microsoftAdminConsentUrl } from "@/lib/microsoft-admin-consent";
import { buttonClass } from "@/components/ui";
import { einstellungenKontext } from "@/lib/buyer-context";
import { customerSetupProgress, EINLADUNG_TEST_KEY, loadOnboarding, onboardingChecklist, stepSkipOf, vonUnsAbgehakt } from "@/lib/onboarding";
import { einladungAbsender } from "@/lib/calendar/app-kalender";
import { TestEinladung } from "./test-einladung";
import { prisma } from "@/lib/prisma";
import { supportConfig } from "@/lib/support";
import { PROVIDER } from "@/lib/legal-texts";
import { HelpCallPicker, MetaAccessForm, QuestionnaireForm, StepExits, WeiterButton, type AngabenInitial } from "./forms";
import { AngabeFrage, ErstinfoBestaetigen, ErstinfoTeil, ImpressumBestaetigen, type AngabenWerte } from "./ablauf";
import { angabenNachbarn, angabenStart, asAngabenTeil, bestaetigteTeile, einrichtungGruppen, erstinfoTeile, istGemeinsam, provisionKurz, SCHRITT_TITEL, schrittHref, schrittStelle, type AngabenTeil, type Schritt } from "@/lib/einrichtung-ablauf";
import { customerProductKeys } from "@/lib/provision-server";
import { PROVISION_PRODUCTS, type ProductKey, type RateSpec } from "@/lib/provision";
import { istAllianzVertreter } from "@/lib/vertreter-seite";
import { schrittAuswege, zeigePostfachVersichererHinweis } from "@/lib/einrichtung-auswege";
import { anredeAusVorname } from "@/lib/vorname-anrede";
import { grussName } from "@/lib/vermittler-nennung";
import { leoWillkommen } from "@/lib/leo";
import { Leo } from "@/components/leo";
import { ServiceMails } from "@/app/buyer/einstellungen/assistent/service-mails";
import { VollmachtVersandWahl } from "@/components/vollmacht-versand-wahl";
import { BeratungsdokuEinrichtungFrage } from "@/components/beratungsdoku-frage";
import { BeratungsdokuSchalter } from "@/components/beratungsdoku-schalter";
import { serviceMailsDaten } from "@/lib/mail/service-mails-daten";
import { impressumUrlAus } from "@/lib/impressum-fehlt";
import { autoVersuchNoetig, impressumAutomatisch } from "@/lib/impressum-auto";
import { loadErstinfo } from "@/lib/erstinformation";
import { SmtpForm } from "@/app/buyer/postfach/forms";
import { googleMailFreigegeben, microsoftMailAvailable } from "@/lib/mail/postfach";
import { PostfachVerbindenKnoepfe } from "@/components/postfach-verbinden";
import { mitKampagnen, PPL_NUR_LEADS } from "@/lib/offer-pricing";
import { appInstalled, loadSetupSettings, videoEmbedUrl, type MetaCheck, type SetupStepKey } from "@/lib/selbst-einrichtung";
import { helpCallSlots } from "@/lib/help-call";
import { IphoneAppSchritt } from "@/components/iphone-app";
import { geraetAusUserAgent } from "@/lib/app-store";
import { appAngemeldetFuerKunde } from "@/lib/app-store-server";
import { headers } from "next/headers";
import { getAppUrl } from "@/lib/email";
import { loadCustomerProvision } from "@/lib/provision-server";
import Link from "next/link";
import { MONATSBERICHTE_AKTIV } from "@/lib/monatsbericht/aktiv";
import { selfConnectEnabled } from "@/lib/whatsapp/dialog360-partner";
import { ERROR_HELP, FIRMENGERAET, parseConnectPath } from "@/lib/whatsapp/connect-guide";
import { WhatsAppGuide } from "@/components/whatsapp-guide";
import { WaCheckButton, WaPendingRefresh, WaResetButton } from "./wa-check";
import { WaInvited } from "./wa-invited";
import { metaFensterFuerKunde } from "@/lib/whatsapp/meta-signup";
import type { MetaFensterConfig, MetaSignupFehler } from "@/lib/whatsapp/meta-signup-shared";
import { FEHLER_TEXT } from "@/lib/whatsapp/meta-signup-shared";
import { MetaVerifizierungSchritt } from "@/components/meta-verifizierung";
import { ladeMetaVerifizierung } from "@/lib/whatsapp/meta-verifizierung";
import { AllianzForm, AllianzVerbunden, LeadTimesForm, SourcePicker, VideoRaumForm } from "@/components/calendar-sources";
import { loadTerminFormate } from "@/lib/termin-formate-server";
import { loadCalendarSetup } from "@/lib/calendar/setup-view";
import { terminAdresseFuer } from "@/lib/calendar/termin-weiterleitung-server";
import {
  connectAllianzAction,
  disconnectAllianzAction,
  disconnectNativeCalendarAction,
  ohneOnlineKalenderAction,
  removeIcsAction,
  saveIcsAction,
  saveVideoRaumAction,
  saveLeadTimesAction,
} from "@/app/buyer/kalender/source-actions";

import { TestleadSelbst } from "./selbst";
import { asVollmachtVersand, VERSAND_FRAGE } from "@/lib/maklervollmacht/regeln";
import { normalizeRegisterNummer } from "@/lib/erstinformation-shared";
import { vertriebFuer } from "@/lib/tarifauswahl-server";
import { einrichtungUntertitel, startNochVorne } from "@/lib/einrichtung-untertitel";
import { nowMs } from "@/lib/now";

export const dynamic = "force-dynamic";
export const metadata = { title: "Einrichtung | performancegrowth" };

const dateFmt = (d: Date) =>
  new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "2-digit", month: "long", year: "numeric" }).format(d);

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ gcal?: string; wa?: string; schritt?: string; weg?: string; teil?: string }> }) {
  const ctx = await einstellungenKontext();
  if (!ctx) redirect("/login");
  if (ctx.teamRole === "advisor") redirect("/buyer");
  let ob = await loadOnboarding({ customerId: ctx.customerId });
  if (!ob) redirect("/buyer");
  // Impressum automatisch von der Webseite (Ole, 19.12.2026, lib/impressum-auto.ts): einmal je Kunde, kurze Frist, nicht
  // in der Admin-Vorschau. Gefunden: Daten neu laden, damit Angaben und Erstinformation vorausgefüllt sind.
  if (!ctx.preview && ob.package !== PPL_NUR_LEADS && autoVersuchNoetig(ob.websiteInfo)) {
    const r = await impressumAutomatisch(ctx.customerId).catch(() => null);
    if (r === "gefunden") ob = (await loadOnboarding({ customerId: ctx.customerId })) ?? ob;
  }
  // „Nur Leads“ braucht keine Einrichtung (Ole, 30.11.2026, Kuhn sah Kalender, Postfach, Assistent …): auch hier umleiten,
  // nicht nur im Layout (das bei manchen Navigationen nicht neu rendert), und auch, wenn nur das Onboarding-Paket es sagt
  if (ob.package === PPL_NUR_LEADS || (await istNurLeadsKonto(ctx.customerId))) redirect("/buyer/leads");
  const { gcal, wa, schritt: schrittParam, weg, teil } = await searchParams;
  const offer = ob.offerId
    ? await prisma.offer.findUnique({ where: { id: ob.offerId }, select: { paymentStatus: true, paidAt: true, isTest: true } })
    : null;
  const items = onboardingChecklist(ob, offer);
  const done = (k: string) => items.find((i) => i.key === k)?.done ?? false;
  const software = ob.package !== "service";
  // Pay-per-Lead + Software (Ole, 19.11.2026): keine eigenen Kampagnen, also kein Schritt „Meta freigeben“ und kein Werbebudget
  const kampagnen = mitKampagnen(ob.package);
  // Fortschritt nur aus den Schritten, die der Kunde selbst erledigt (nicht Zahlung, Login, unsere Arbeit).
  const settings = await loadSetupSettings();
  const businessId = settings.businessId;
  const video = (k: SetupStepKey) => settings.videos[k] ?? null;
  const readOnly = ctx.preview;
  // Kalender-Schritt: Admin in der Vorschau darf schreiben (Ole, 14.12.2026, lib/buyer-write.ts adminVorschauKalender)
  const kalenderRo = readOnly;
  // Kranken, BU und Leben freigeschaltet (AVV-Ergänzung, lib/policen/regeln.ts)
  const gesundheitAn = gesundheitFreigegeben(ob.customer);
  const newUi = await isNewUi(ctx.customerId);
  const provisionGeladen = await loadCustomerProvision(ctx.customerId);
  // Von uns abgehakt (Kundenakte) zählt wie hinterlegt
  const provision = { ...provisionGeladen, confirmed: provisionGeladen.confirmed || vonUnsAbgehakt(ob.stepSkips, "provision") };
  const [appDone, appAngemeldet] = await Promise.all([appInstalled(ctx.customerId), appAngemeldetFuerKunde(ctx.customerId)]);
  // Gerät aus dem User-Agent (App, iPhone, Android, Computer) für den Schritt „App aufs Handy“
  const geraet = geraetAusUserAgent((await headers()).get("user-agent"));
  // Eine Zählung wie auf der Startseite und im Menü: nur Schritte, die der Kunde selbst erledigt
  const progress = customerSetupProgress(items, { appDone, provisionDone: provision.confirmed });
  const overall = { done: progress.done, total: progress.total, percent: progress.percent, open: progress.open };
  // Live und nichts mehr offen = fertig. Live mit offenen Software-Schritten (z. B. nach Paketwechsel): Fortschritt zeigen.
  const fertig = !!ob.liveAt && overall.open.length === 0;
  // WhatsApp selbst verbinden (360dialog), nur mit Software und wenn der Partner-Zugang eingerichtet ist.
  const waEnabled = software && selfConnectEnabled();
  const waAccount = waEnabled
    ? await prisma.whatsAppAccount.findUnique({ where: { customerId: ctx.customerId }, select: { status: true, phoneNumber: true, dialog360ChannelId: true, dialog360InviteEmail: true, wabaId: true } })
    : null;
  // Meta-Fenster bei uns statt Einladung von 360dialog (nur mit Umgebungsvariablen und Schalter im Admin, lib/whatsapp/meta-signup.ts)
  const metaFenster = waEnabled ? await metaFensterFuerKunde(ctx.customerId).catch(() => null) : null;
  // Unternehmensverifizierung bei Meta (gespeicherter Stand, kein Live-Abruf): im WhatsApp-Schritt, nicht blockierend
  const metaStand = waEnabled ? await ladeMetaVerifizierung(ctx.customerId).catch(() => null) : null;
  // Adresse der Einladung: die des Inhabers (in der Vorschau eines Admins nicht dessen eigene, Ole 20.11.2026)
  const waInhaberEmail = !waEnabled
    ? ctx.email
    : ctx.preview
      ? ((await prisma.user.findFirst({ where: { customerId: ctx.customerId, teamRole: "owner" }, orderBy: { createdAt: "asc" }, select: { email: true } }))?.email ?? ctx.email)
      : ctx.email;
  // Ohne Zutun schon erledigt (Ole, 19.12.2026): Kranken/BU/Leben bei intern freigeschalteten Konten gar nicht zeigen
  const automatischErledigt = (k: string) => k === "policenGesundheit" && !!(ob.customer?.policenIntern || ob.customer?.isTest);
  const has = (k: string) => items.some((i) => i.key === k) && !automatischErledigt(k);
  const isDone = (k: string) => (k === "app" ? appDone : k === "provision" ? provision.confirmed : done(k));
  // Zwei Gruppen (Ole, 19.12.2026, lib/einrichtung-ablauf.ts): gemeinsam im Einrichtungstermin bzw. selbst, Schritt für Schritt
  const vorhanden = [
    ...(kampagnen ? ["metaAccess"] : []),
    ...(waEnabled ? ["whatsapp"] : []),
    ...(software ? ["calendar", "mailbox"] : []),
    "questionnaire",
    "provision",
    ...(software && has("erstinfo") ? ["erstinfo"] : []),
    ...["maklervollmacht", "serviceMails", "policenGesundheit", "beratungsdoku", "bestandImport", "reviewLink", "team"].filter(has),
    "app",
  ];
  const gruppen = einrichtungGruppen(vorhanden.map((key) => ({ key, done: isDone(key) })));
  // Rücksprünge von außen: Kalender (Google/Microsoft), WhatsApp (360dialog) öffnen ihren Schritt
  const schritt = schrittParam && vorhanden.includes(schrittParam) ? schrittParam : gcal ? "calendar" : wa || weg ? (waEnabled ? "whatsapp" : null) : null;
  // „Später“ bzw. nach dem Erledigen: zum nächsten offenen Selbst-Schritt (gemeinsame Schritte: zurück zur Übersicht)
  const laterHref = (k: string) => (istGemeinsam(k) ? schrittHref(null) : schrittHref(schrittStelle(gruppen.selbst, k).weiter));
  const showGoogleMail = googleMailFreigegeben();
  const helpUpcoming = ob.helpCallAt && ob.helpCallAt > new Date();
  const slots = !helpUpcoming && !ob.liveAt ? await helpCallSlots().catch(() => []) : [];
  // Einrichtungstermin (60 Minuten): gemeinsam Meta, WhatsApp, Kalender, Postfach
  const slots60 = !helpUpcoming && !ob.liveAt && !gruppen.gemeinsamFertig && !schritt ? await helpCallSlots(60).catch(() => []) : [];
  const calendar = await loadCalendarSetup(ctx.customerId, ctx.customerId);
  // „Ich habe keinen Online-Kalender“ (25.11.2026): persönliche Termin-Adresse gleich im Kalenderschritt zeigen
  const terminAdresse =
    calendar.status.ohneOnlineKalender ? await terminAdresseFuer(ctx.customerId, ctx.customerId).catch(() => null) : null;
  const kundeBasis = await prisma.customer.findUnique({ where: { id: ctx.customerId }, select: { vermittlerTyp: true, leadAddress: true, vollmachtVersand: true } });
  const vermittlerTyp = kundeBasis?.vermittlerTyp ?? "vertreter";
  const makler = vermittlerTyp === "makler";
  // Maklervollmacht (Ole, 18.11.2026): Pflichtfrage ohne Vorauswahl, nur Makler; beantwortet eingeklappt und änderbar
  const vvVersand = asVollmachtVersand(kundeBasis?.vollmachtVersand);
  // Erstinformation (§ 15 VersVermV) und Einwilligungstext fürs Leadformular
  const erstinfo = software ? await loadErstinfo(ctx.customerId) : null;
  // Leo begrüßt beim ersten Besuch (noch kein eigener Schritt erledigt, nicht live): „Willkommen, Herr Becker!“ (lib/leo.ts).
  // Keine Zeitangabe zu den Anzeigen: die Einrichtung dauert für den Kunden 20 bis 30 Minuten, die Kampagne danach länger.
  const leoGruss =
    !fertig && !ob.liveAt && overall.done === 0
      ? leoWillkommen(
          await (async () => {
            const me = ctx.userId ? await prisma.user.findUnique({ where: { id: ctx.userId }, select: { displayName: true } }).catch(() => null) : null;
            const name = erstinfo?.daten.name?.trim() || me?.displayName || null;
            const an = erstinfo?.anrede === "Herr" || erstinfo?.anrede === "Frau" ? erstinfo.anrede : anredeAusVorname(name?.split(/\s+/)[0] ?? null);
            return grussName({ name, anrede: an });
          })(),
        )
      : null;
  // Beratungsdokumentation (Paket B): kein Pflichtschritt, zählt nicht in den Fortschritt. Nie beantwortet: sichtbare
  // Ja/Nein-Frage (Ole, 18.11.2026, „Ja“ empfohlen); danach der Schalter eingeklappt.
  const bdKunde = software ? await prisma.customer.findUnique({ where: { id: ctx.customerId }, select: { beratungsdokuAn: true, beratungsdokuGefragtAt: true } }) : null;
  const bdAn = software ? (bdKunde?.beratungsdokuAn ?? false) : null;
  const mails = software && !done("serviceMails") ? await serviceMailsDaten(ctx.customerId, ctx.userId, ctx.email) : null;
  // Einrichtung ohne Ole (18.11.2026): Logo, Gesellschaften, Testlead selbst
  const [, vertrieb, waVerbunden, eiTel] = software
    ? await Promise.all([
        null,
        vertriebFuer(ctx.customerId).catch(() => null),
        prisma.whatsAppAccount.findUnique({ where: { customerId: ctx.customerId }, select: { status: true } }).then((w) => w?.status === "connected"),
        prisma.erstinformation.findUnique({ where: { customerId: ctx.customerId }, select: { telefon: true } }).then((e) => e?.telefon ?? ""),
      ])
    : [null, null, false, ""];
  // Allianz-Vertreter (Einrichtung Herr Lohmann, 20.11.2026): Kalender nur über die Vertreternummer, Webex früh abfragen
  const web = (ob.websiteInfo ?? null) as { sourceUrl?: string | null; impressumUrl?: string | null } | null;
  const allianz =
    software &&
    istAllianzVertreter({
      vermittlerTyp,
      versicherer: erstinfo?.daten.versicherer,
      kundenName: ob.customer.name,
      gesellschaften: vertrieb?.vertrieb.gesellschaften,
      webseite: web?.sourceUrl || web?.impressumUrl || null,
      allianzVerbunden: !!calendar.status.allianz,
    });
  // W2 (Ole, 22.11.2026): Allianz-Online-Kalender nur zeigen, wenn Allianz möglich ist. Sind Versicherer bzw.
  // Gesellschaften bekannt und keiner ist die Allianz (z. B. ERGO-Vertreter), fällt die Option weg; unbekannt: anbieten.
  const genannteGesellschaften = [...(erstinfo?.daten.versicherer ?? []), ...(vertrieb?.vertrieb.gesellschaften ?? [])];
  const allianzMoeglich = !makler && (!!calendar.status.allianz || !genannteGesellschaften.length || genannteGesellschaften.some((g) => /allianz/i.test(g)));
  // Allianz-Vertreter ohne Online-Kalender: wie alle anderen über den SourcePicker statt der Vertreternummer
  const allianzWeg = allianz && !calendar.status.ohneOnlineKalender;
  // Ein blauer Knopf im Kalender-Schritt (Usability-Check 25.11.2026): erst „Kalender verbinden“, danach „Zeiten speichern“
  const kalenderDa = !!calendar.status.allianz || calendar.status.native.connected || !!calendar.status.native.app || calendar.status.hasIcs;
  const zeitenZweitrangig = !kalenderDa;
  // Videoraum (Go-live-Prüfung 22.11.2026): fester Link Pflicht, solange weder Google noch Microsoft verbunden ist, auch bei
  // Kalender-Link (ICS) und nach „Mein Versicherer erlaubt das nicht“ (gleiche Regel wie kalenderSchrittFertig).
  const kalenderUebersprungen = !!stepSkipOf(ob.stepSkips, "calendar");
  // Hinweis am Video-Link (Ole, 26.11.2026): erst dringend, wenn ein Weg ohne Google/Microsoft gewählt ist (auch „übersprungen“)
  const videoWegEinr = calendar.videoWeg === "offen" && kalenderUebersprungen ? "ohne" : calendar.videoWeg;
  // Ihre Angaben (Schritt 1): einmal fragen, vorausgefüllt aus Erstinformation, Impressum, Angebot und Vertriebskontakt
  let angaben: AngabenInitial | null = null;
  if (software && erstinfo) {
    const d = erstinfo.daten;
    let telefon = d.telefon;
    if (!telefon) {
      const crm = await prisma.salesContact
        .findUnique({ where: { customerId: ctx.customerId }, select: { phone: true, phones: { select: { phone: true }, take: 1 } } })
        .catch(() => null);
      telefon = (crm?.phone ?? crm?.phones[0]?.phone ?? "").trim();
    }
    angaben = {
      anrede: erstinfo.anrede ?? anredeAusVorname(d.name.split(/\s+/)[0] ?? null) ?? "",
      name: d.name,
      telefon,
      anschrift: d.anschrift,
      registerNummer: erstinfo.registerNummer ?? d.registerNummer,
    };
  }
  const metaInit = {
    adAccount: ob.customer.metaAdAccountId ? `act_${ob.customer.metaAdAccountId}` : "",
    page: ob.customer.metaPageId ?? "",
  };
  const timeFmt = (d: Date) =>
    new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" }).format(d);
  // Rückruf ohne freie Hilfetermine (W6): WhatsApp an unser Team, sonst E-Mail
  const support = supportConfig();
  const rueckrufText = "Hallo, bitte rufen Sie mich zur Einrichtung zurück. Meine Nummer:";
  const rueckrufHref = support.whatsapp
    ? `https://wa.me/${support.whatsapp}?text=${encodeURIComponent(rueckrufText)}`
    : support.email
      ? `mailto:${support.email}?subject=${encodeURIComponent("Rückruf zur Einrichtung")}&body=${encodeURIComponent(rueckrufText)}`
      : null;
  // Hilfetermin: bei Paketen mit Kampagne im Schritt „Meta freigeben“, bei Pay-per-Lead + Software im Schritt „WhatsApp verbinden“
  const hilfeBox = (
      <div id="hilfetermin" className="mt-5 scroll-mt-20 rounded-[var(--radius-md)] border border-[color:var(--border)] p-4">
        <p className="text-[15px] font-medium">Klappt etwas nicht? Wir machen es gemeinsam.</p>
        {helpUpcoming ? (
          <p className="mt-2 text-[15px]">
            Ihr Hilfetermin: <b>{timeFmt(ob.helpCallAt!)} Uhr</b> (15 Minuten, Video).
            {ob.helpCallUrl ? (
              <>
                {" "}
                <a href={ob.helpCallUrl} target="_blank" rel="noreferrer" className="font-medium text-[color:var(--brand)] underline">
                  Zum Video-Call
                </a>
              </>
            ) : null}
          </p>
        ) : slots.length ? (
          <>
            <p className="mb-3 mt-1 text-sm text-[color:var(--muted)]">15 Minuten per Video, wir machen es gemeinsam.</p>
            <HelpCallPicker slots={slots} readOnly={readOnly} />
          </>
        ) : (
          // Keine freien Zeiten (Kalender voll oder nicht erreichbar): anrufen oder Rückruf anfragen (Go-live-Prüfung 19.11.2026, W6)
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2" data-hilfetermin-ohne-zeiten>
            {PROVIDER.phone ? (
              <a href={`tel:${PROVIDER.phone.replace(/[^\d+]/g, "")}`} className={buttonClass("secondary", "md")}>
                <Phone className="h-4 w-4" /> {PROVIDER.phone} anrufen
              </a>
            ) : null}
            {rueckrufHref ? (
              <a href={rueckrufHref} target="_blank" rel="noreferrer" className="text-sm font-semibold text-[color:var(--brand)] underline">
                Rückruf anfragen
              </a>
            ) : null}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[color:var(--muted)]">
          <span>Schnelle Frage zwischendurch?</span>
          <HilfeChatButton className="inline-flex items-center gap-1.5 font-semibold text-[color:var(--brand)]" />
          <span>Sie antwortet sofort, auch abends.</span>
        </div>
      </div>
  );

  // ─── Inhalte der gemeinsamen Schritte (wie bisher, jetzt je ein eigener Bildschirm) ──────────────────────────────
  const kalenderInhalt = (
    <>
            <p className="mb-4 text-sm text-[color:var(--muted)]">
              Damit Leads nur Termine bekommen, wenn Sie wirklich Zeit haben.
            </p>
            <VideoHint url={video("calendar")} />
            {gcal === "connected" ? <p className="mb-3 text-sm font-medium text-emerald-700">Kalender verbunden.</p> : null}
            {gcal && gcal !== "connected" ? (
              <p className="mb-3 text-sm font-medium text-rose-700">
                {gcal === "consent"
                  ? makler
                    ? "Ihr Unternehmen muss die Verbindung erst freigeben. Kein Problem: Öffnen Sie unten „Andere Quelle für freie Zeiten“ und hinterlegen Sie einen Kalender-Link, oder rufen Sie kurz an."
                    : "Ihr Unternehmen muss die Verbindung erst freigeben. Kein Problem: Öffnen Sie unten „Andere Quelle für freie Zeiten“ (Allianz-Online-Kalender oder Kalender-Link), oder rufen Sie kurz an."
                  : "Das hat nicht geklappt. Bitte noch einmal versuchen oder kurz anrufen, dann erledigen wir es gemeinsam."}
              </p>
            ) : null}
            {gcal === "consent" && microsoftAdminConsentUrl() ? <MicrosoftAdminConsent url={microsoftAdminConsentUrl()!} /> : null}
            {allianzWeg ? (
              // Allianz-Vertreter (Ole, 20.11.2026): Microsoft 365, Kalenderfreigabe und Vertreter-Seite sind gesperrt, nur die
              // Vertreternummer klappt. Also eine Sache zuerst, Buchungen laufen über den App-Kalender mit Einladung per Mail.
              <div data-kalender-allianz>
                {calendar.status.allianz ? (
                  <AllianzVerbunden
                    allianz={calendar.status.allianz}
                    disconnectAction={disconnectAllianzAction}
                    readOnly={kalenderRo}
                    appKalender={!!calendar.status.native.app}
                  />
                ) : (
                  <AllianzForm action={connectAllianzAction} readOnly={kalenderRo} />
                )}
              </div>
            ) : (
              <SourcePicker
                status={calendar.status}
                readOnly={kalenderRo}
                connectLinks={{ google: "/api/google/connect", microsoft: "/api/microsoft/connect" }}
                icsAction={saveIcsAction}
                removeIcsAction={removeIcsAction}
                allianzAction={connectAllianzAction}
                disconnectAllianzAction={disconnectAllianzAction}
                disconnectNativeAction={disconnectNativeCalendarAction}
                allianzOption={allianzMoeglich}
                ohneKalenderAction={ohneOnlineKalenderAction}
                beratungszeiten={calendar.beratungszeiten}
                einladungAn={calendar.einladungAn}
                terminAdresse={terminAdresse}
              />
            )}
            {calendar.status.native.app ? (
              // App-Kalender/Allianz: Termine kommen als Einladung per Mail; erst nach bestätigtem Test erledigt (22.11.2026)
              <div className="mt-5">
                <TestEinladung absender={einladungAbsender()} angekommen={!!stepSkipOf(ob.stepSkips, EINLADUNG_TEST_KEY)} readOnly={readOnly} />
              </div>
            ) : null}
            <div className="mt-6 border-t border-[color:var(--border)] pt-5">
              {allianz && calendar.videoRoomUrl ? (
                // Schon in „Ihre Angaben“ eingetragen: nur anzeigen, ändern hinter einem Klick
                <details className="text-sm" data-video-raum-bekannt>
                  <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                    <span className="block text-[15px] font-medium">Ihr Link für Videotermine</span>
                    <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[color:var(--muted)]">
                      <span className="min-w-0 break-all">{calendar.videoRoomUrl}</span>
                      <span className="font-medium text-[color:var(--brand)] underline">ändern</span>
                    </span>
                  </summary>
                  <div className="mt-3">
                    <VideoRaumForm action={saveVideoRaumAction} readOnly={kalenderRo} initial={calendar.videoRoomUrl} weg={videoWegEinr} teamsLinkFehlt={calendar.teamsLinkFehlt} />
                  </div>
                </details>
              ) : (
                <VideoRaumForm action={saveVideoRaumAction} readOnly={kalenderRo} initial={calendar.videoRoomUrl} weg={videoWegEinr} teamsLinkFehlt={calendar.teamsLinkFehlt} />
              )}
            </div>
            <div id="beratungszeiten" className="mt-6 scroll-mt-20 border-t border-[color:var(--border)] pt-5">
              <p className="text-[15px] font-medium">Wann dürfen Leads Termine buchen?</p>
              <p className="mb-3 mt-1 text-sm text-[color:var(--muted)]">
                Unser Assistent schlägt nur diese Zeiten vor, und nur wenn Sie dann frei sind. Einzelne Zeiten sperren Sie unter{" "}
                <Link href="/buyer/kalender" className="font-medium text-[color:var(--brand)] underline">
                  Mein Kalender
                </Link>
                .
              </p>
              <LeadTimesForm initial={calendar.leadTimes} action={saveLeadTimesAction} readOnly={kalenderRo} source={calendar.source} zweitrangig={zeitenZweitrangig} />
            </div>
            {allianzWeg ? (
              // Selten gebraucht: Google, Outlook oder Kalender-Link nur eingeklappt
              <details className="group/anders mt-6 rounded-[var(--radius-md)] border border-[color:var(--border)] [&>summary::-webkit-details-marker]:hidden" data-anderer-kalender>
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-[15px] font-medium">Anderen Kalender verbinden</span>
                  <span className="flex items-center gap-1 text-sm text-[color:var(--muted)]">
                    <span className="group-open/anders:hidden">Google, Outlook, Link</span>
                    <ChevronDown className="h-4 w-4 transition group-open/anders:rotate-180" />
                  </span>
                </summary>
                <div className="border-t border-[color:var(--border)] p-4">
                  <SourcePicker
                    status={calendar.status}
                    readOnly={kalenderRo}
                    connectLinks={{ google: "/api/google/connect", microsoft: "/api/microsoft/connect" }}
                    icsAction={saveIcsAction}
                    removeIcsAction={removeIcsAction}
                    allianzAction={connectAllianzAction}
                    disconnectAllianzAction={disconnectAllianzAction}
                    disconnectNativeAction={disconnectNativeCalendarAction}
                    ohneAllianz
                    ohneKalenderAction={ohneOnlineKalenderAction}
                    beratungszeiten={calendar.beratungszeiten}
                    einladungAn={calendar.einladungAn}
                  />
                </div>
              </details>
            ) : null}
            {!done("calendar") ? (
              <StepExits
                laterHref={laterHref("calendar")}
                readOnly={kalenderRo}
                // Allianz: die Vertreternummer klappt immer, „erlaubt das nicht“ wäre eine Sackgasse. Makler (W3, Ole
                // 22.11.2026): kein Versicherer, der den Kalender verbieten könnte. Schon übersprungen, aber der Video-Link
                // fehlt: nur der Link hilft weiter (lib/einrichtung-auswege.ts).
                skips={schrittAuswege("calendar", { makler, allianz, uebersprungen: kalenderUebersprungen })}
              />
            ) : null}
    </>
  );
  const postfachInhalt = (
    <>
            <p className="mb-3 text-sm text-[color:var(--muted)]">
              Damit schreiben Sie Leads direkt aus der App an, mit Vorlagen und auf Wunsch mit dem Angebot im Anhang. Die E-Mails gehen über Ihr eigenes Postfach,
              Antworten landen dort. Wir senden nur E-Mails, die Sie selbst auslösen, und lesen Ihr Postfach nicht.
            </p>
            {zeigePostfachVersichererHinweis(vermittlerTyp) ? (
              <p className="mb-4 rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-postfach-gesellschaft>
                Manche Versicherer (z. B. für Ausschließlichkeitsvertreter) erlauben nicht, das dienstliche Postfach mit anderen Programmen zu verbinden. Klären Sie
                das im Zweifel vorher. Sie können den Schritt überspringen.
              </p>
            ) : null}
            {ob.customer.mailFeaturesOff ? (
              <p className="text-sm text-[color:var(--muted)]">
                E-Mail-Funktionen sind ausgeschaltet. Wieder einschalten unter{" "}
                <Link href="/buyer/postfach" className="font-medium text-[color:var(--brand)] underline">
                  Einstellungen → E-Mail-Postfach
                </Link>
                .
              </p>
            ) : done("mailbox") ? (
              <p className="text-sm font-medium text-emerald-700">Postfach verbunden.</p>
            ) : (
              <>
                <PostfachVerbindenKnoepfe google={showGoogleMail} microsoft={microsoftMailAvailable()} readOnly={readOnly} adminConsentUrl={microsoftAdminConsentUrl()} />
                <details className="mt-3 rounded-[var(--radius-md)] border border-[color:var(--border)] px-4 py-3">
                  <summary className="cursor-pointer text-[15px] font-medium">Anderer Anbieter (SMTP, z. B. IONOS, Strato, T-Online, GMX)</summary>
                  <div className="mt-3">
                    <SmtpForm readOnly={readOnly} />
                  </div>
                </details>
                <StepExits laterHref={laterHref("mailbox")} readOnly={readOnly} skips={schrittAuswege("mailbox", { makler })} />
              </>
            )}
    </>
  );
  const metaInhalt = (
    <>
          <p className="text-sm text-[color:var(--muted)]">So schalten wir die Anzeigen in Ihrem Werbekonto und Leads kommen direkt bei Ihnen an. Das Budget bleibt bei Ihnen.</p>
          <VideoHint url={video("metaAccess")} />
          {/* Vorprüfung (Ole, 20.11.2026, Einrichtung Herr Lohmann): ohne zweistufige Anmeldung bzw. ohne Bestätigung des zweiten
              Admins bleibt die Partnerfreigabe hängen. Gleiches Muster wie „Vorher kurz prüfen“ bei WhatsApp. */}
          <div className="mt-4 rounded-[var(--radius-md)] border border-[color:var(--border)] bg-[color:var(--surface-sunken,#f8fafc)] px-4 py-3" data-meta-vorpruefung>
            <p className="text-[15px] font-medium">Vorher kurz prüfen:</p>
            <ul className="mt-2 space-y-2.5 text-[15px]">
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--muted)]" />
                <span>
                  <b>Zweistufige Authentifizierung</b> bei Ihrem Facebook-Konto an? Sonst lässt Meta keine Freigabe zu: einschalten unter{" "}
                  <a href="https://accountscenter.facebook.com/password_and_security" target="_blank" rel="noreferrer" className="font-medium text-[color:var(--brand)] underline">
                    Kontenübersicht → Passwort und Sicherheit
                  </a>
                  .
                </span>
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--muted)]" />
                <span>
                  <b>Zweiter Admin</b> in Ihrem Business-Konto? Dann muss er die Freigabe bestätigen: Sagen Sie ihm vorher Bescheid, damit er die Anfrage im
                  Business Manager gleich bestätigt.
                </span>
              </li>
              <li className="flex gap-2" data-meta-firmengeraet>
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--muted)]" />
                <span>
                  <b>Privater Computer:</b> {FIRMENGERAET}
                </span>
              </li>
            </ul>
          </div>
          <p className="mt-4 text-[15px] font-medium">So geben Sie uns Zugriff (ca. 3 Minuten)</p>
          <details className="my-4 rounded-[var(--radius-md)] border border-[color:var(--border)] bg-[color:var(--surface-sunken,#f8fafc)] px-4 py-3 text-[15px]">
            <summary className="cursor-pointer font-medium">Noch kein Business Manager? So legen Sie ihn an</summary>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5">
              <li>
                <a href="https://business.facebook.com/overview" target="_blank" rel="noreferrer" className="font-medium text-[color:var(--brand)] underline">
                  business.facebook.com
                </a>{" "}
                öffnen und mit Ihrem privaten Facebook-Profil anmelden (es bleibt unsichtbar für Kunden).
              </li>
              <li>
                <b>Business-Portfolio erstellen</b>: Name Ihrer Agentur, Ihr Name und Ihre geschäftliche E-Mail, dann die
                E-Mail bestätigen.
              </li>
              <li>
                Unter <b>Einstellungen → Konten → Seiten</b> Ihre Facebook-Seite hinzufügen (gibt es noch keine Seite, dort
                direkt eine neue anlegen).
              </li>
              <li>
                Unter <b>Einstellungen → Konten → Werbekonten</b> ein Werbekonto hinzufügen oder neu erstellen (Währung EUR,
                Zeitzone Berlin).
              </li>
              <li>
                Im Werbekonto unter <b>Abrechnung</b> eine Zahlungsmethode (z. B. Kreditkarte) hinterlegen. Darüber zahlen
                Sie das Werbebudget direkt an Meta.
              </li>
              <li>Danach weiter mit den Schritten unten.</li>
            </ol>
          </details>
          <ol className="my-4 list-decimal space-y-1.5 pl-5 text-[15px]">
            <li>
              <a href="https://business.facebook.com/settings/partners" target="_blank" rel="noreferrer" className="font-medium text-[color:var(--brand)] underline">
                Meta Business-Einstellungen → Partner
              </a>{" "}
              öffnen.
            </li>
            <li>
              <b>Hinzufügen</b> → „Einem Partner Zugriff auf deine Assets gewähren“ (so heißt der Knopf bei Meta).
            </li>
            <li>
              Unsere Business-ID eingeben: <b className="select-all">{businessId}</b>
            </li>
            <li>
              Ihr <b>Werbekonto</b> (Kampagnen verwalten), Ihre <b>Facebook-Seite</b> mit <b>„Volle Kontrolle“</b> (nötig, damit Leads direkt
              bei Ihnen ankommen) und Ihren <b>Datensatz (Pixel)</b> mit voller Kontrolle bzw. <b>„Verwalten“</b> auswählen, ggf. auch Instagram,
              und speichern.
            </li>
          </ol>
          <p className="text-sm text-[color:var(--muted)]">
            Über den Datensatz erfährt Meta, welche Ihrer Leads zu Terminen und Verträgen werden, und kann die Anzeigen danach ausrichten.
          </p>
          <details className="my-4 rounded-[var(--radius-md)] border border-[color:var(--border)] bg-[color:var(--surface-sunken,#f8fafc)] px-4 py-3 text-[15px]" data-dataset-help>
            <summary className="cursor-pointer font-medium">Noch keinen Datensatz? So legen Sie ihn an</summary>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5">
              <li>
                <a href="https://business.facebook.com/events_manager2" target="_blank" rel="noreferrer" className="font-medium text-[color:var(--brand)] underline">
                  Meta Events Manager
                </a>{" "}
                öffnen.
              </li>
              <li>
                Links auf <b>Datenquellen verbinden</b> (bzw. <b>„+“ → Neue Datenquelle hinzufügen</b>) tippen und <b>Web</b> wählen.
              </li>
              <li>Einen Namen eingeben, z. B. den Namen Ihrer Agentur, und den Datensatz erstellen. Eine Webseite brauchen Sie dafür nicht.</li>
              <li>
                Den Datensatz Ihrem <b>Werbekonto</b> zuordnen (in den Einstellungen des Datensatzes oder unter{" "}
                <b>Business-Einstellungen → Datenquellen → Datensätze → Assets verbinden</b>).
              </li>
              <li>Danach wie oben unter Partner für unser Business freigeben (Schritt 4).</li>
            </ol>
          </details>
          <div className="my-4">
            <p className="mb-3 text-[15px] font-medium">Dann Werbekonto und Seite eintragen und prüfen</p>
            <MetaAccessForm
              initial={{ adAccount: metaInit.adAccount, page: metaInit.page }}
              lastCheck={(ob.metaCheck ?? null) as MetaCheck | null}
              readOnly={readOnly}
            />
          </div>
          {hilfeBox}
    </>
  );
  const whatsappInhalt = (
    <>
            <VideoHint url={video("whatsapp")} />
            <WhatsAppStep wa={wa} weg={weg} account={waAccount} done={done("whatsapp")} readOnly={readOnly} email={waAccount?.dialog360InviteEmail ?? waInhaberEmail} hilfeSchritt={kampagnen ? "metaAccess" : "whatsapp"} metaFenster={metaFenster} />
            {done("whatsapp") ? <MetaVerifizierungSchritt stand={metaStand} /> : null}
            {kampagnen ? null : hilfeBox}
            {!done("whatsapp") ? (
              <StepExits
                laterHref={laterHref("whatsapp")}
                readOnly={readOnly}
                skips={schrittAuswege("whatsapp", { makler })}
              />
            ) : null}
    </>
  );

  // ─── Ein Schritt auf einem eigenen Bildschirm ──────────────────────────────────────────────────────────────────
  if (schritt) {
    const gemeinsam = istGemeinsam(schritt);
    const stelle = schrittStelle(gruppen.selbst, schritt);
    const fertigHier = isDone(schritt);
    const weiterHref = gemeinsam ? schrittHref(null) : schrittHref(stelle.weiter);
    const zurueckHref = gemeinsam ? schrittHref(null) : schrittHref(stelle.zurueck);
    // Titel und ein Satz Nutzen je Bildschirm (bei Unterfragen: die Frage selbst)
    let titel = SCHRITT_TITEL[schritt] ?? "Einrichtung";
    let satz: React.ReactNode = null;
    let unter: { nummer: number; gesamt: number; name: string } | null = null;
    let inhalt: React.ReactNode = null;
    // Hauptaktion „Weiter“ unten, wenn der Schritt erledigt ist und der Inhalt selbst keine hat
    let weiterKnopf = fertigHier;
    // Zurück innerhalb eines Schritts (Unterfragen); sonst zum vorherigen Schritt
    let stelleZurueck: string | null = null;
    // Schritt hat eigene Ausgänge („Später“, „Brauche ich nicht“): unten kein zweites „Später“
    let eigeneAuswege = false;

    if (schritt === "questionnaire") {
      if (software && angaben) {
        const bestaetigt = bestaetigteTeile(ob.questionnaire);
        const t: AngabenTeil = asAngabenTeil(teil) ?? angabenStart(fertigHier ? [] : bestaetigt);
        const n = angabenNachbarn(t);
        unter = { nummer: n.nummer, gesamt: n.gesamt, name: "Ihre Angaben" };
        const web = (ob.websiteInfo ?? null) as { registerNumber?: string | null; address?: string | null; phone?: string | null } | null;
        const formate = await loadTerminFormate(ctx.customerId);
        const werte: AngabenWerte = {
          anrede: angaben.anrede,
          name: angaben.name,
          firma: erstinfo?.daten.firma ?? "",
          telefon: angaben.telefon,
          anschrift: angaben.anschrift,
          registerNummer: angaben.registerNummer,
          vorOrt: formate.vorOrt,
          ansprache: kundeBasis?.leadAddress === "du" ? "du" : "sie",
        };
        // Herkunft vorausgefüllter Werte (nur bestätigen lassen)
        const vonWeb = (wert: string, webWert: string | null | undefined) => !!wert && !!webWert && wert.replace(/\s+/g, " ").trim() === webWert.replace(/\s+/g, " ").trim();
        const quelle =
          t === "register"
            ? werte.registerNummer
              ? normalizeRegisterNummer(web?.registerNumber) === normalizeRegisterNummer(werte.registerNummer)
                ? "Ihrem Impressum"
                : "Ihren Angaben"
              : null
            : t === "anschrift"
              ? werte.anschrift
                ? vonWeb(werte.anschrift, web?.address)
                  ? "Ihrem Impressum"
                  : "Ihren Angaben"
                : null
              : t === "telefon"
                ? werte.telefon
                  ? vonWeb(werte.telefon, web?.phone)
                    ? "Ihrem Impressum"
                    : "Ihren Angaben"
                  : null
                : t === "name" && werte.name
                  ? vonWeb(werte.name, (ob.websiteInfo as { representative?: string | null } | null)?.representative)
                    ? "Ihrem Impressum"
                    : "Ihrem Konto"
                  : null;
        const fragen: Record<AngabenTeil, [string, string]> = {
          name: ["Wie heißen Sie?", "So nennt Sie Ihr Assistent gegenüber Ihren Leads."],
          telefon: ["Unter welcher Nummer erreichen Kunden Sie?", "Steht in Ihrer Erstinformation und Ihrer E-Mail-Signatur."],
          anschrift: ["Wo ist Ihre Agentur?", "Ihre Geschäftsanschrift für Erstinformation und Signatur."],
          register: [werte.registerNummer ? "Ist das Ihre Registernummer?" : "Wie lautet Ihre Registernummer?", "Aus dem IHK-Vermittlerregister, Pflichtangabe in der Erstinformation."],
          vorort: ["Sollen Termine auch vor Ort in Ihrer Agentur stattfinden?", "Telefon und Video bietet Ihr Assistent immer an."],
          ansprache: ["Wie sollen Ihre Leads angesprochen werden?", "Gilt für WhatsApp, Terminnachrichten und E-Mail-Vorlagen."],
        };
        titel = fragen[t][0];
        satz = fragen[t][1];
        inhalt = <AngabeFrage key={t} teil={t} werte={werte} quelle={quelle} readOnly={readOnly} danach={laterHref("questionnaire")} />;
        weiterKnopf = false;
        if (n.zurueck) stelleZurueck = schrittHref("questionnaire", n.zurueck);
      } else {
        satz = "Nur noch, wie Sie arbeiten möchten.";
        inhalt = (
          <QuestionnaireForm
            software={software}
            initial={{ ...((ob.questionnaire ?? {}) as Record<string, unknown>), ansprache: kundeBasis?.leadAddress === "du" ? "du" : "sie" } as unknown as Record<string, never>}
            formate={await loadTerminFormate(ctx.customerId)}
            readOnly={readOnly}
          />
        );
      }
    } else if (schritt === "provision") {
      titel = "Stimmen Ihre Provisionen?";
      satz = "Damit schätzt die App bei jedem Abschluss Ihre Provision.";
      const gebuchtRoh = (await customerProductKeys(ctx.customerId).catch(() => [] as ProductKey[])).filter((k) => provision.rates[k]);
      const label = (k: ProductKey) => PROVISION_PRODUCTS.find((p) => p.key === k)?.label ?? k;
      const alleSaetze = PROVISION_PRODUCTS.filter((p) => p.key !== "sonstiges" && provision.rates[p.key]).map((p) => p.key);
      // Gebuchte Produkte zuerst; ohne Buchung die ersten drei, der Rest hinter „Weitere Produkte“
      const gebucht = gebuchtRoh.length ? gebuchtRoh : alleSaetze.slice(0, 3);
      const weitere = PROVISION_PRODUCTS.filter((p) => alleSaetze.includes(p.key) && !gebucht.includes(p.key));
      // Direkt an der Zeile ändern (Ole, 19.12.2026), ohne Umweg über „Sätze ändern“; Versicherer-Auswahl hier raus
      const z = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
      const pz = (n: number | undefined) => (n ? z(n * 100) : "");
      const felder = (r: RateSpec): ProvisionZeile["felder"] => {
        const bestand = { f: "trail" as const, label: "Bestand pro Jahr", einheit: "%", prozent: true };
        if (r.kind === "percent") return [{ f: "rate", label: "Abschluss", einheit: "%", prozent: true, wert: pz(r.rate) || "0" }, { ...bestand, wert: pz(r.trail) }];
        if (r.kind === "monthly") return [{ f: "months", label: "Monatsbeiträge", einheit: "×", prozent: false, wert: z(r.months) }, { ...bestand, wert: pz(r.trail) }];
        if (r.kind === "beitragssumme") return [{ f: "promille", label: "Beitragssumme", einheit: "‰", prozent: false, wert: z(r.promille) }, { ...bestand, wert: pz(r.trail) }];
        if (r.kind === "honorar") return [{ f: "months", label: "Monate Ersparnis", einheit: "×", prozent: false, wert: z(r.months) }, { f: "fixedAmount", label: "oder fest", einheit: "€", prozent: false, wert: r.fixedAmount ? z(r.fixedAmount) : "" }];
        return [{ f: "amount", label: "Je Abschluss", einheit: "€", prozent: false, wert: z(r.amount) }];
      };
      const zeilen = (keys: ProductKey[]): ProvisionZeile[] =>
        keys.map((k) => ({ key: k, label: label(k), kurz: provisionKurz(provision.rates[k]!), felder: felder(provision.rates[k]!) }));
      inhalt = (
        <div data-provision-schritt>
          <p className="mb-2 text-sm font-medium">{provision.typ === "makler" ? "Übliche Sätze für Makler" : "Übliche Sätze für Vertreter"}</p>
          <div data-provision-gebucht>
            <ProvisionZeilen zeilen={zeilen(gebucht)} readOnly={readOnly || !!ctx.demo} />
          </div>
          {weitere.length ? (
            <details className="group/weitere mt-2" data-provision-weitere>
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium text-[color:var(--brand)] [&::-webkit-details-marker]:hidden">
                Weitere Produkte ({weitere.length})
                <ChevronDown className="h-4 w-4 transition group-open/weitere:rotate-180" aria-hidden />
              </summary>
              <div className="mt-1">
                <ProvisionZeilen zeilen={zeilen(weitere.map((p) => p.key))} readOnly={readOnly || !!ctx.demo} />
              </div>
            </details>
          ) : null}
          <WeiterButton kind="provision" next={laterHref("provision")} readOnly={readOnly} label={provision.confirmed ? "Weiter" : "Stimmt so"} className="mt-6" />
        </div>
      );
    } else if (schritt === "erstinfo" && erstinfo) {
      const teile = erstinfoTeile(erstinfo.status);
      const d = erstinfo.daten;
      // Wiedereinstieg: alles da, nur noch bestätigen; sonst ab dem ersten Bildschirm mit fehlender Angabe
      const fehltNurBestaetigung = erstinfo.fehlt.every((f) => f === "Bestätigung der Angaben");
      const t = teil && teile.includes(teil) ? teil : erstinfo.vollstaendig || fehltNurBestaetigung ? "bestaetigen" : "status";
      const i = teile.indexOf(t);
      const naechster = schrittHref("erstinfo", teile[i + 1] ?? "bestaetigen");
      unter = t === "bestaetigen" ? null : { nummer: i + 1, gesamt: teile.length, name: "Erstinformation" };
      if (i > 0) stelleZurueck = schrittHref("erstinfo", teile[i - 1]);
      const impressumUrl = impressumUrlAus(ob.websiteInfo);
      const titelJe: Record<string, [string, string]> = {
        status: ["Wie sind Sie registriert?", "So steht es im Vermittlerregister. Der Status bestimmt auch Ihre Provisionssätze."],
        versicherer: [erstinfo.status === "mehrfachvertreter" ? "Für welche Versicherer sind Sie tätig?" : "Für welchen Versicherer sind Sie tätig?", "Pflichtangabe für Vertreter."],
        impressum: [impressumUrl ? "Ist das Ihr Impressum?" : "Wie lautet Ihre Webseite?", impressumUrl ? "Ihre Seiten für Kunden verlinken es als Anbieterangaben." : "Wir suchen Ihr Impressum dort und füllen Ihre Angaben damit vor."],
        ihk: ["Bei welcher IHK sind Sie registriert?", "Pflichtangabe in der Erstinformation."],
        pflicht: ["Stimmen diese Angaben?", "Übliche Werte, bitte nur ändern, wenn es bei Ihnen anders ist."],
        bestaetigen: [
          erstinfo.vollstaendig ? "Ihre Erstinformation" : "Bitte einmal prüfen und bestätigen",
          "Ihr Assistent schickt sie jedem neuen Lead beim ersten Kontakt, das ist Pflicht (§ 15 VersVermV).",
        ],
      };
      titel = titelJe[t][0];
      satz = titelJe[t][1];
      weiterKnopf = false;
      inhalt =
        t === "impressum" ? (
          <ImpressumBestaetigen url={impressumUrl} weiter={naechster} readOnly={readOnly} />
        ) : t === "bestaetigen" ? (
          // Kein eigener „fertig“-Bildschirm mehr (Ole, 19.12.2026): immer die Übersicht, jede Zeile antippbar
          (
            <ErstinfoBestaetigen
              daten={d}
              anrede={erstinfo.anrede}
              registerNummer={erstinfo.registerNummer ?? d.registerNummer}
              fileName={erstinfo.fileName}
              vorschauHref={erstinfo.token ? `/erstinformation/${erstinfo.token}/pdf` : null}
              weiter={laterHref("erstinfo")}
              readOnly={readOnly}
              bearbeiten={{
                status: schrittHref("erstinfo", "status"),
                versicherer: teile.includes("versicherer") ? schrittHref("erstinfo", "versicherer") : null,
                register: schrittHref("questionnaire", "register"),
                adresse: schrittHref("questionnaire", "anschrift"),
                ihk: schrittHref("erstinfo", "ihk"),
                pflicht: schrittHref("erstinfo", "pflicht"),
                impressum: schrittHref("erstinfo", "impressum"),
              }}
              impressum={impressumUrl}
            />
          )
        ) : (
          <ErstinfoTeil
            key={t}
            teil={t as "status" | "versicherer" | "ihk" | "pflicht"}
            daten={d}
            weiter={naechster}
            readOnly={readOnly}
            ausImpressum={t === "status" && !!erstinfo.impressum?.status}
          />
        );
    } else if (schritt === "maklervollmacht") {
      titel = VERSAND_FRAGE;
      satz = "Für Ihre Kunden, die Sie als Makler beauftragen.";
      inhalt = <VollmachtVersandWahl wert={vvVersand ?? null} darf={!readOnly} />;
    } else if (schritt === "serviceMails") {
      titel = mails ? "Sollen Terminmails in Ihrem Namen rausgehen?" : "Service-Mails in Ihrem Namen";
      satz = mails ? "Bestätigung, Erinnerung und „Nicht erreicht“ schicken wir automatisch mit Ihrem Namen und Ihrer Signatur. Antworten landen bei Ihnen." : satz;
      inhalt = mails ? (
        <ServiceMails {...mails} canEdit={!readOnly} weiterHref={laterHref("serviceMails")} />
      ) : (
        <p className="text-[15px]" data-service-mails-fertig>
          {ob.customer.mailFeaturesOff ? "E-Mail-Funktionen sind aus: Sie kopieren die Texte im Kontakt oder öffnen sie im eigenen Mailprogramm." : "Eingerichtet: Terminbestätigung und Erinnerungen gehen in Ihrem Namen raus."}{" "}
          <Link href="/buyer/einstellungen/assistent#mails" className="font-medium text-[color:var(--brand)] underline">
            Ändern unter Einstellungen
          </Link>
        </p>
      );
      weiterKnopf = !mails;
    } else if (schritt === "policenGesundheit") {
      // Einschalten ohne Zwei-Faktor-Anmeldung (Ole, 19.12.2026); sie wird beim Öffnen der Unterlagen verlangt
      // (AVV-Ergänzung § 5, docs/datenschutz.md TOM). Ein Satz dazu, die Karte führt mit einer Hauptaktion durch.
      titel = "Kranken, BU und Leben einschalten";
      satz = "Die Zwei-Faktor-Anmeldung brauchen Sie erst, wenn Sie Unterlagen öffnen.";
      eigeneAuswege = true;
      inhalt = (
        <>
          {fertigHier && !gesundheitAn ? (
            <p className="text-[15px] text-[color:var(--muted)]">Übersprungen. Einschalten können Sie es jederzeit unter Einstellungen.</p>
          ) : (
            <PolicenFreischaltungKarte
              ctx={ctx}
              ort="einstellungen"
              className="-mx-5"
              ohneKopf
              leer={
                <p className="text-[15px] text-[color:var(--muted)]" data-policen-gesundheit-leer>
                  {ctx.preview
                    ? "Das schaltet der Inhaber mit seinem eigenen Login frei, nicht in der Kundenansicht."
                    : "Wir schalten es für Sie frei, sobald die geschützte Ablage bereit ist. Sie müssen jetzt nichts tun."}
                </p>
              }
            />
          )}
          {!fertigHier ? <StepExits laterHref={laterHref("policenGesundheit")} readOnly={readOnly} skips={[{ kind: "skip:policenGesundheit:nicht_noetig", label: "Brauche ich nicht" }]} /> : null}
        </>
      );
    } else if (schritt === "beratungsdoku") {
      titel = "Beratungsdokumentation vorbereiten lassen?";
      satz = "Spart Ihnen nach jedem Termin die Schreibarbeit.";
      inhalt = (
        <div data-beratungsdoku-schritt>
          <ol className="space-y-3 text-[15px]">
            {[
              "Nach jedem Termin füllt die App die Dokumentation aus Ihren Notizen und dem Chat vor.",
              "Sie prüfen sie an der Terminkarte und ergänzen, was fehlt.",
              "Mit einem Tipp geht sie an Ihren Kunden zur Bestätigung.",
            ].map((x, i) => (
              <li key={x} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold tabular-nums text-[color:var(--brand-dark)] ring-1 ring-[color:var(--brand)]/20" aria-hidden>
                  {i + 1}
                </span>
                <span>{x}</span>
              </li>
            ))}
          </ol>
          {fertigHier ? (
            <div className="mt-5 rounded-[var(--radius-md)] border border-[color:var(--border)] bg-white">
              <BeratungsdokuSchalter an={bdAn ?? false} darf={!readOnly} />
            </div>
          ) : (
            <div className="-mx-5 mt-5">
              <BeratungsdokuEinrichtungFrage darf={!readOnly} />
            </div>
          )}
        </div>
      );
    } else if (schritt === "bestandImport" || schritt === "reviewLink" || schritt === "team") {
      const m = {
        bestandImport: { satz: "Für Ihre Bestandskunden-Kampagnen: Excel oder CSV hochladen, die App erkennt die Spalten.", href: "/buyer/bestand/import", knopf: "Kundenliste hochladen", skip: { kind: "skip:bestandImport:spaeter", label: "Mache ich später selbst" } },
        reviewLink: { satz: "Mit Ihrem Link „Bewertung schreiben“ bittet die App zufriedene Kunden um eine Google-Bewertung.", href: "/buyer/empfehlungen", knopf: "Link hinterlegen", skip: { kind: "skip:reviewLink:nicht_noetig", label: "Ich habe kein Google-Profil" } },
        team: { satz: "Jeder Berater bekommt einen eigenen Login und sieht nur seine Leads.", href: "/buyer/team", knopf: "Berater einladen", skip: { kind: "skip:team:spaeter", label: "Mache ich später" } },
      }[schritt];
      satz = m.satz;
      eigeneAuswege = true;
      inhalt = (
        <>
          {!fertigHier ? (
            <Link href={m.href} className={buttonClass("primary", "md", "min-h-[52px] w-full text-base font-semibold")}>
              {m.knopf}
            </Link>
          ) : null}
          {!fertigHier ? <StepExits laterHref={laterHref(schritt)} readOnly={readOnly} skips={[m.skip]} /> : null}
        </>
      );
    } else if (schritt === "app") {
      titel = "App aufs Handy";
      inhalt = (
        <>
          <VideoHint url={video("app")} />
          <ol className="mb-5 space-y-2 text-[15px]" data-app-schritte>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-[color:var(--brand-dark)] ring-1 ring-[color:var(--brand)]/20" aria-hidden>
                1
              </span>
              App installieren und mit Ihrem Login anmelden.
            </li>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-[color:var(--brand-dark)] ring-1 ring-[color:var(--brand)]/20" aria-hidden>
                2
              </span>
              Bei „Mitteilungen erlauben?“ auf Erlauben tippen.
            </li>
          </ol>
          <IphoneAppSchritt geraet={geraet} appUrl={appHost()} readOnly={readOnly} angemeldet={appAngemeldet} />
        </>
      );
    } else if (schritt === "calendar") {
      titel = "Kalender verbinden";
      inhalt = kalenderInhalt;
      weiterKnopf = false;
    } else if (schritt === "mailbox") {
      titel = "E-Mail-Postfach verbinden";
      inhalt = postfachInhalt;
      weiterKnopf = false;
    } else if (schritt === "metaAccess") {
      titel = "Meta-Konto freigeben";
      inhalt = metaInhalt;
      weiterKnopf = false;
    } else if (schritt === "whatsapp") {
      titel = "WhatsApp verbinden";
      inhalt = whatsappInhalt;
      weiterKnopf = false;
    }

    return (
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-4 sm:px-6 sm:py-8" data-einrichtung-schritt={schritt}>
        <nav className="flex min-h-11 items-center justify-between gap-3" aria-label="Einrichtung">
          <Link href={schrittHref(null)} className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-sm)] px-2 text-sm font-medium text-[color:var(--muted)] hover:text-[color:var(--brand)]">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Übersicht
          </Link>
          {!gemeinsam ? (
            <span className="text-sm tabular-nums text-[color:var(--muted)]" data-schritt-zaehler>
              Schritt {stelle.nummer} von {stelle.gesamt}
            </span>
          ) : (
            <span className="text-sm text-[color:var(--muted)]">Gemeinsamer Schritt</span>
          )}
        </nav>
        {!gemeinsam ? <Segmente schritte={gruppen.selbst} aktuell={schritt} /> : null}
        <section key={`${schritt}-${teil ?? ""}`} className="schritt-in mt-5 rounded-[var(--radius-lg)] bg-[color:var(--brand-soft)] p-5 sm:p-7" aria-labelledby="schritt-titel">
          {unter ? (
            <p className="text-sm font-medium text-[color:var(--brand-dark)]" data-unterfrage>
              {unter.name}, Frage {unter.nummer} von {unter.gesamt}
            </p>
          ) : fertigHier && !gemeinsam ? (
            <p className="flex items-center gap-1.5 text-sm font-medium text-[color:var(--success)]">
              <CheckCircle2 className="h-4 w-4" aria-hidden /> Erledigt
            </p>
          ) : null}
          <h1 id="schritt-titel" className="mt-1 text-[22px] font-semibold leading-tight tracking-tight text-pretty sm:text-2xl">
            {titel}
          </h1>
          {satz ? <p className="mt-2 text-[15px] leading-relaxed text-[color:var(--foreground)]/80">{satz}</p> : null}
          {gemeinsam && !fertigHier ? (
            <p className="mt-3 flex gap-2 rounded-[var(--radius-md)] bg-white px-4 py-3 text-[15px] shadow-[var(--shadow-sm)]" data-gemeinsam-hinweis>
              <Video className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--brand)]" aria-hidden />
              <span>
                Das erledigen wir gemeinsam im Einrichtungstermin. Sie können auch jetzt schon selbst starten.
              </span>
            </p>
          ) : null}
          <div className="mt-6">{inhalt}</div>
          {weiterKnopf ? (
            <Link href={weiterHref} className={buttonClass("primary", "md", "mt-6 min-h-[52px] w-full text-base font-semibold")} data-schritt-weiter>
              {stelle.weiter || gemeinsam ? "Weiter" : "Zur Übersicht"}
            </Link>
          ) : null}
        </section>
        <div className="mt-3 flex min-h-11 items-center justify-between gap-3 text-sm">
          {stelleZurueck ?? (stelle.zurueck && !gemeinsam) ? (
            <Link href={stelleZurueck ?? zurueckHref} className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-sm)] px-2 font-medium text-[color:var(--muted)] hover:text-[color:var(--brand)]">
              <ArrowLeft className="h-4 w-4" aria-hidden /> Zurück
            </Link>
          ) : (
            <span />
          )}
          {!fertigHier && !gemeinsam && !eigeneAuswege ? (
            <Link href={laterHref(schritt)} className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] px-2 font-medium text-[color:var(--muted)] hover:text-[color:var(--brand)]" data-schritt-spaeter>
              Später
            </Link>
          ) : null}
        </div>
      </main>
    );
  }

  // ─── Übersicht: was erledigt ist, was offen, „Weiter machen“ als Hauptaktion ─────────────────────────────────────
  const selbstErledigt = gruppen.selbst.filter((s) => s.done).length;
  const gemeinsamErledigt = gruppen.gemeinsam.filter((s) => s.done).length;
  const start = !ob.liveAt && selbstErledigt === 0;
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader back="/buyer" title="Einrichtung" subtitle={einrichtungUntertitel(ob, new Date(nowMs()))} />

      {/* Ihr Teil: Fortschritt in Segmenten (je Schritt eins) und EINE Hauptaktion */}
      <section className="overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-md)]" aria-labelledby="selbst-titel" data-setup-progress>
        <div className="p-5 sm:p-6">
          {gruppen.selbstFertig ? (
            <div className="text-center" data-selbst-fertig>
              <div className="haken-kreis mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 ring-1 ring-emerald-200" aria-hidden>
                <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none">
                  <path d="M5 12.5l4.5 4.5L19 7.5" className="haken-strich" stroke="var(--success)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h2 id="selbst-titel" className="mt-4 text-[22px] font-semibold tracking-tight">
                {fertig ? "Alles eingerichtet, Sie sind live." : "Ihr Teil ist erledigt."}
              </h2>
              <p className="mx-auto mt-1 max-w-sm text-[15px] text-[color:var(--muted)]">
                {fertig ? "Neue Leads bekommen jetzt in wenigen Minuten eine Nachricht." : gruppen.gemeinsamFertig ? "Den Rest erledigen wir bis zum Start." : "Der Rest folgt gemeinsam im Einrichtungstermin."}
              </p>
            </div>
          ) : (
            <>
              {leoGruss && start ? (
                <div className="mb-5 flex items-center gap-4" data-leo-willkommen>
                  <Leo pose="hallo" size={96} wippen className="max-[359px]:h-20 max-[359px]:w-20" />
                  <div className="min-w-0">
                    <p className="text-lg font-semibold leading-snug">{leoGruss.titel}</p>
                    <p className="mt-1 text-[15px] text-[color:var(--muted)]">{leoGruss.text}</p>
                  </div>
                </div>
              ) : null}
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="selbst-titel" className="text-[15px] font-semibold">
                  Erledigen Sie selbst
                </h2>
                <span className="text-sm tabular-nums text-[color:var(--muted)]">
                  {selbstErledigt} von {gruppen.selbst.length}
                </span>
              </div>
              <Segmente schritte={gruppen.selbst} aktuell={gruppen.naechster} />
              <p className="mt-3 text-sm text-[color:var(--muted)]">
                Noch ca. {gruppen.minutenOffen} Minuten, eine Frage nach der anderen. Jede Antwort wird sofort gespeichert.
              </p>
              <Link
                href={schrittHref(gruppen.naechster)}
                className={buttonClass("primary", "md", "mt-5 h-auto min-h-[52px] w-full justify-between gap-3 whitespace-normal px-5 py-3 text-left text-base font-semibold")}
                data-weiter-machen
              >
                <span className="min-w-0">
                  {start ? "Los geht’s" : "Weiter"}: {SCHRITT_TITEL[gruppen.naechster ?? ""]}
                </span>
                <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
              </Link>
            </>
          )}
        </div>
        <ol className="border-t border-[color:var(--border)]" aria-label="Ihre Schritte">
          {gruppen.selbst.map((s, i) => (
            <SchrittZeile key={s.key} id={s.key} href={schrittHref(s.key)} titel={SCHRITT_TITEL[s.key]} done={s.done} nummer={i + 1} aktuell={s.key === gruppen.naechster} />
          ))}
        </ol>
      </section>

      {/* Gemeinsam im Einrichtungstermin: kompakt, mit Status; selbst starten bleibt möglich (Zeile antippen) */}
      {gruppen.gemeinsam.length ? (
        <section className="mt-6 overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-sm)]" aria-labelledby="gemeinsam-titel" data-gemeinsam>
          <div className="flex items-start gap-3 p-5 sm:p-6">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--brand-soft)] text-[color:var(--brand)]" aria-hidden>
              <Video className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="gemeinsam-titel" className="text-[15px] font-semibold">
                  Machen wir gemeinsam im Einrichtungstermin
                </h2>
                <span className="shrink-0 text-sm tabular-nums text-[color:var(--muted)]">
                  {gemeinsamErledigt} von {gruppen.gemeinsam.length}
                </span>
              </div>
              {gruppen.gemeinsamFertig ? (
                <p className="mt-1 text-sm text-[color:var(--muted)]">Alles verbunden.</p>
              ) : helpUpcoming ? (
                <p className="mt-1 text-[15px]" data-einrichtungstermin>
                  Ihr Termin: <b className="font-semibold">{timeFmt(ob.helpCallAt!)} Uhr</b>.{" "}
                  {ob.helpCallUrl ? (
                    <a href={ob.helpCallUrl} target="_blank" rel="noreferrer" className="font-medium text-[color:var(--brand)] underline">
                      Zum Video-Termin
                    </a>
                  ) : null}
                </p>
              ) : (
                <p className="mt-1 text-sm text-[color:var(--muted)]">Wir verbinden es zusammen per Video, Sie müssen nichts vorbereiten.</p>
              )}
            </div>
          </div>
          <ul className="border-t border-[color:var(--border)]">
            {gruppen.gemeinsam.map((s) => (
              <SchrittZeile key={s.key} id={s.key} href={schrittHref(s.key)} titel={SCHRITT_TITEL[s.key]} done={s.done} icon={GEMEINSAM_ICON[s.key]} offenText="im Termin" />
            ))}
          </ul>
          {!gruppen.gemeinsamFertig && !helpUpcoming && !ob.liveAt ? (
            <div className="border-t border-[color:var(--border)] p-5 sm:p-6" id="hilfetermin">
              {slots60.length ? (
                <>
                  <p className="mb-3 text-[15px] font-medium">Termin wählen (60 Minuten per Video)</p>
                  <HelpCallPicker slots={slots60} readOnly={readOnly} minuten={60} knopf="Einrichtungstermin buchen" />
                </>
              ) : (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm" data-hilfetermin-ohne-zeiten>
                  <span className="text-[color:var(--muted)]">Noch kein Termin? Wir melden uns, oder:</span>
                  {PROVIDER.phone ? (
                    <a href={`tel:${PROVIDER.phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-[color:var(--brand)]">
                      <Phone className="h-4 w-4" aria-hidden /> {PROVIDER.phone} anrufen
                    </a>
                  ) : null}
                  {rueckrufHref ? (
                    <a href={rueckrufHref} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold text-[color:var(--brand)]">
                      Rückruf anfragen
                    </a>
                  ) : null}
                </div>
              )}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Unser Teil und Start (zählt nicht in den Fortschritt des Kunden) */}
      <Step title="Start" icon={Rocket} done={!!ob.liveAt}>
        {!ob.liveAt ? <OurPart ours={progress.ours} startDate={startNochVorne(ob.startDate, new Date(nowMs())) ? ob.startDate : null} /> : null}
        {software && waVerbunden && !ob.liveAt ? (
          <div className="mt-4">
            <TestleadSelbst phone={eiTel} readOnly={readOnly} schonGetestet={!!ob.testLeadAt} />
          </div>
        ) : null}
        {kampagnen ? (
          <p className="mt-3 text-sm text-[color:var(--muted)]">
            {startNochVorne(ob.startDate, new Date(nowMs())) ? `Am ${dateFmt(ob.startDate)} ` : "Zum Start "}
            gehen die Anzeigen live. Ihr Werbebudget passen Sie jederzeit selbst an:{" "}
            <Link href="/buyer/wachstum#budget" className="font-medium text-[color:var(--brand)] underline">
              Budget ändern
            </Link>
          </p>
        ) : (
          <p className="mt-3 text-sm text-[color:var(--muted)]" data-start-ppl>
            {startNochVorne(ob.startDate, new Date(nowMs())) ? `Ab ${dateFmt(ob.startDate)} ` : "Ab dem Start "}
            bekommt jeder Lead, den Sie per Pay-per-Lead bestellen, in wenigen Minuten eine WhatsApp-Nachricht. Leads bestellen Sie unter <b>Wachstum → Leads bestellen</b>.
          </p>
        )}
        {MONATSBERICHTE_AKTIV ? (
          <p className="mt-2 text-sm text-[color:var(--muted)]" data-start-monatsbericht>
            Ihren Monatsbericht bekommen Sie Anfang jedes Monats per E-Mail, alle Berichte unter{" "}
            <Link href="/buyer/zahlen#monatsberichte" className="font-medium text-[color:var(--brand)] underline">
              Zahlen → Monatsberichte
            </Link>
            .
          </p>
        ) : null}
      </Step>

      {newUi && !readOnly ? (
        <p className="mt-5 text-sm">
          <Link href="/buyer/einfuehrung" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-[color:var(--brand)]" data-einrichtung-video>
            <PlayCircle className="h-4 w-4" aria-hidden /> So arbeiten Sie mit der Software: Einführungsvideo (ca. 4 Minuten)
          </Link>
        </p>
      ) : null}
    </main>
  );
}

const GEMEINSAM_ICON: Record<string, typeof Rocket> = { metaAccess: KeyRound, whatsapp: MessageCircle, calendar: CalendarDays, mail: Mail, mailbox: Mail };

/**
 * Fortschritt in Segmenten, je Selbst-Schritt eins (der Ablauf ist wirklich eine Folge): erledigt voll, aktuell
 * halb, offen leer. Der eine markante Moment der Seite, ruhig und ohne Bewegung.
 */
function Segmente({ schritte, aktuell }: { schritte: Schritt[]; aktuell: string | null }) {
  const erledigt = schritte.filter((s) => s.done).length;
  return (
    <div
      className="mt-3 flex gap-1"
      role="progressbar"
      aria-label="Fortschritt der Einrichtung"
      aria-valuemin={0}
      aria-valuemax={schritte.length}
      aria-valuenow={erledigt}
      aria-valuetext={`${erledigt} von ${schritte.length} Schritten erledigt`}
      data-segmente
    >
      {schritte.map((s) => (
        <span
          key={s.key}
          className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${
            s.done ? "bg-[color:var(--brand)]" : s.key === aktuell ? "bg-[color:var(--brand)]/35" : "bg-[color:var(--border-strong)]"
          }`}
        />
      ))}
    </div>
  );
}

/** Zeile der Übersicht: Status links, Titel, Pfeil. Ganze Zeile antippbar (mind. 56 px). */
function SchrittZeile({
  id,
  href,
  titel,
  done,
  nummer,
  aktuell = false,
  icon: Icon,
  offenText,
}: {
  id: string;
  href: string;
  titel: string;
  done: boolean;
  nummer?: number;
  aktuell?: boolean;
  icon?: typeof Rocket;
  offenText?: string;
}) {
  return (
    <li id={id} className="scroll-mt-20 border-b border-[color:var(--border)] last:border-b-0">
      <Link
        href={href}
        className={`flex min-h-14 items-center gap-3 px-5 py-2.5 transition hover:bg-[color:var(--surface-sunken)] focus-visible:bg-[color:var(--surface-sunken)] focus-visible:outline-none sm:px-6 ${aktuell ? "bg-[color:var(--brand-soft)]/50" : ""}`}
        aria-current={aktuell ? "step" : undefined}
        data-schritt-zeile={id}
      >
        {done ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[color:var(--success)] ring-1 ring-emerald-200">
            <Check className="h-4 w-4" aria-hidden />
          </span>
        ) : Icon ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--surface-sunken)] text-[color:var(--muted)] ring-1 ring-[color:var(--border)]">
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        ) : (
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ring-1 ${aktuell ? "bg-[color:var(--brand)] text-white ring-[color:var(--brand)]" : "bg-white text-[color:var(--muted)] ring-[color:var(--border-strong)]"}`}
            aria-hidden
          >
            {nummer}
          </span>
        )}
        <span className={`min-w-0 flex-1 text-[15px] ${done ? "text-[color:var(--muted)]" : "font-medium"}`}>{titel}</span>
        <span className="shrink-0 text-xs font-medium text-[color:var(--muted)]">{done ? <span className="sr-only">erledigt</span> : aktuell ? <span className="text-[color:var(--brand)]">Als Nächstes</span> : offenText ?? <span className="sr-only">offen</span>}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-[color:var(--muted)]" aria-hidden />
      </Link>
    </li>
  );
}

/** Unser Teil der Einrichtung – nur zur Info, zählt nicht in den Fortschritt des Kunden. */
function OurPart({ ours, startDate }: { ours: { key: string; done: boolean }[]; startDate: Date | null }) {
  const short = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "numeric", month: "long" });
  const label = (k: string) =>
    k === "whatsapp" ? "WhatsApp verbinden" : k === "campaign" ? "Kampagne & Leadformular" : k === "testLead" ? "Testlead" : startDate ? `Start am ${short.format(startDate)}` : "Start";
  return (
    <div className="mt-2 text-sm">
      <span className="font-medium">Unser Teil: </span>
      <span className="text-[color:var(--muted)]">
        {ours.map((o, i) => (
          <span key={o.key}>
            {i > 0 ? " · " : ""}
            {label(o.key)}
            {o.done ? " ✓" : ""}
          </span>
        ))}
      </span>
    </div>
  );
}

/** Kurzes Erklärvideo je Schritt (Loom/YouTube eingebettet, sonst als Link). Ohne Video nichts. */
function VideoHint({ url }: { url: string | null }) {
  if (!url) return null;
  const embed = videoEmbedUrl(url);
  return embed ? (
    <div className="my-3 overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--border)]">
      <iframe src={embed} title="Kurzes Erklärvideo" className="aspect-video w-full" allow="fullscreen; picture-in-picture" loading="lazy" />
    </div>
  ) : (
    <a href={url} target="_blank" rel="noreferrer" className="my-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[color:var(--brand)]">
      <PlayCircle className="h-4 w-4" /> Kurzes Erklärvideo ansehen
    </a>
  );
}

/** Adresse der App ohne https:// (für die Handy-Anleitung). */
function appHost(): string {
  try {
    return getAppUrl().replace(/^https?:\/\//, "");
  } catch {
    return "app.performancegrowth.de";
  }
}

/** Ruhige Infokarte (Start, unser Teil): kein Schritt des Kunden, zählt nicht mit. */
function Step({ title, icon: Icon, done, children }: { title: string; icon: typeof Rocket; done: boolean; children: React.ReactNode }) {
  return (
    <section className="mt-6 rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface)] p-5 sm:p-6" aria-labelledby="start-titel" data-einrichtung-start>
      <h2 id="start-titel" className="flex items-center gap-2 text-[15px] font-semibold">
        {done ? <CheckCircle2 className="h-5 w-5 text-[color:var(--success)]" aria-hidden /> : <Icon className="h-4 w-4 text-[color:var(--muted)]" aria-hidden />}
        {title}
      </h2>
      {children}
    </section>
  );
}

const WA_MESSAGES: Record<string, { ok: boolean; text: string }> = {
  ok: { ok: true, text: "WhatsApp ist verbunden. Wir prüfen noch die Nachrichtenvorlagen und schalten den Assistenten dann ein." },
  pending: { ok: true, text: "Fast geschafft: Ihre Nummer wird bei WhatsApp noch eingerichtet. Das dauert meist nur wenige Minuten, Sie müssen nichts weiter tun." },
  error: { ok: false, text: "Das hat nicht geklappt. Kein Problem: Wir haben eine Nachricht bekommen und melden uns bei Ihnen. Sie können es auch gleich noch einmal versuchen." },
  state: { ok: false, text: "Der Link war abgelaufen. Bitte noch einmal auf „WhatsApp verbinden“ tippen." },
  forbidden: { ok: false, text: "Das kann nur der Inhaber des Kontos." },
  off: { ok: false, text: "Das Verbinden ist gerade nicht verfügbar. Wir richten WhatsApp gemeinsam mit Ihnen ein." },
  invited: { ok: true, text: "Ihr Konto bei unserem WhatsApp-Partner ist angelegt. Bitte öffnen Sie jetzt dessen E-Mail und legen Sie Ihr Passwort fest." },
};

/** Schritt „WhatsApp verbinden“: Erklärung, Knopf zum 360dialog-Onboarding, Status. */
function WhatsAppStep({
  wa,
  weg,
  account,
  done,
  readOnly,
  email,
  hilfeSchritt = "metaAccess",
  metaFenster = null,
}: {
  /** Meta-Fenster bei uns (Embedded Signup); null = Einladung von 360dialog */
  metaFenster?: MetaFensterConfig | null;
  email: string;
  /** Schritt mit dem Hilfetermin (Pay-per-Lead + Software: ohne Schritt „Meta freigeben“) */
  hilfeSchritt?: string;
  wa?: string;
  weg?: string;
  account: { status: string; phoneNumber: string | null; dialog360ChannelId: string | null; wabaId?: string | null } | null;
  done: boolean;
  readOnly: boolean;
}) {
  // Fehler aus dem Meta-Fenster (?wa=meta_…): zeigt der Knopf selbst mit nächster Handlung
  const metaFehler = wa?.startsWith("meta_") && wa.slice(5) in FEHLER_TEXT ? (wa.slice(5) as MetaSignupFehler) : null;
  const invitedNow = !done && account?.status === "invited";
  // Bei offener Einladung erklärt der Schritt selbst alles, die grüne Meldung wäre doppelt.
  const msg = wa && !(wa === "invited" && invitedNow) ? WA_MESSAGES[wa] : undefined;
  // Meta-Fenster: Nummer ist bei 360dialog übergeben (WABA-ID), der Kanal kommt per Partner-Webhook bzw. Cron
  const pending = !done && account?.status === "pending" && (!!account.dialog360ChannelId || !!account.wabaId);
  const invited = invitedNow;
  return (
    <>
      {msg ? <p className={`mb-3 text-sm font-medium ${msg.ok ? "text-emerald-700" : "text-rose-700"}`}>{msg.text}</p> : null}
      {wa === "error" ? (
        <div className="mb-4 rounded-[var(--radius-md)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <p className="font-medium">Häufige Ursachen:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {ERROR_HELP.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {done ? (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> Verbunden{account?.phoneNumber ? `: +${account.phoneNumber.replace(/^\+/, "")}` : ""}
          </p>
          <p className="text-sm text-[color:var(--muted)]">
            Ihr Assistent schreibt neue Leads ab dem Start über diese Nummer an. Alle Gespräche finden Sie unter „Nachrichten“.
          </p>
        </div>
      ) : invited ? (
        <div>
          <WaInvited email={email} readOnly={readOnly} path={parseConnectPath(weg)} />
          <WaCheckButton readOnly={readOnly} />
          <WaResetButton readOnly={readOnly} />
        </div>
      ) : msg?.ok ? null : pending ? (
        <p className="text-sm font-medium text-amber-700">
          Fast geschafft: Ihre Nummer wird bei WhatsApp noch eingerichtet. Das dauert meist nur wenige Minuten, dann steht hier von selbst „Verbunden“. Sie müssen nichts weiter tun, wir melden uns, falls etwas fehlt.
        </p>
      ) : (
        <>
          <p className="mb-4 text-sm text-[color:var(--muted)]">
            Über diese Nummer schreibt Ihr Assistent neuen Leads in Ihrem Namen. Das Verbinden machen Sie einmal, es dauert etwa {metaFenster ? 5 : 10} Minuten.
          </p>
          {/* Erst die Nummer wählen, dann die passende Liste (WhatsAppGuide, Usability-Check 25.11.2026) */}
          <WhatsAppGuide
            initialPath={parseConnectPath(weg)}
            readOnly={readOnly}
            inviteEmail={email || undefined}
            helpHref={`/buyer/einrichtung?schritt=${hilfeSchritt}#hilfetermin`}
            metaFenster={metaFenster}
            metaFehler={metaFehler}
          />
          {/* Beim Meta-Fenster kommt das Ergebnis direkt zurück, „Verbindung prüfen“ braucht es erst im Zustand „Fast geschafft“ */}
          {metaFenster ? null : <WaCheckButton readOnly={readOnly} />}
        </>
      )}
      {pending ? (
        <>
          <WaPendingRefresh />
          <WaCheckButton readOnly={readOnly} intro={false} />
          <WaResetButton readOnly={readOnly} />
        </>
      ) : null}
    </>
  );
}
