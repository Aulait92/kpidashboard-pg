import { istNurLeadsKonto } from "@/lib/nur-leads";
import { redirect } from "next/navigation";
import { gesundheitFreigegeben } from "@/lib/policen/regeln";
import { PolicenFreischaltungKarte } from "@/components/policen-freischaltung-karte";
import { isNewUi } from "@/lib/new-ui";
import { HilfeChatButton } from "@/components/hilfe-chat";
import { CalendarDays, CheckCircle2, ShieldCheck, ChevronDown, ClipboardCheck, ClipboardList, FileSignature, FileText, KeyRound, Mail, MessageCircle, MessageCircleQuestion, Percent, Phone, PlayCircle, Rocket, Route, Smartphone, Star, Upload, Users } from "lucide-react";
import { PageHeader } from "@/components/buyer-shell";
import { MicrosoftAdminConsent } from "@/components/microsoft-admin-consent";
import { microsoftAdminConsentUrl } from "@/lib/microsoft-admin-consent";
import { buttonClass, Card } from "@/components/ui";
import { einstellungenKontext } from "@/lib/buyer-context";
import { customerSetupProgress, EINLADUNG_TEST_KEY, loadOnboarding, onboardingChecklist, stepSkipOf, vonUnsAbgehakt } from "@/lib/onboarding";
import { einladungAbsender } from "@/lib/calendar/app-kalender";
import { TestEinladung } from "./test-einladung";
import { prisma } from "@/lib/prisma";
import { supportConfig } from "@/lib/support";
import { PROVIDER } from "@/lib/legal-texts";
import { DatenschutzUrlForm, HelpCallPicker, ImpressumUrlForm, MetaAccessForm, QuestionnaireForm, SkipButton, StepExits, WeiterButton, type AngabenInitial } from "./forms";
import { istAllianzVertreter } from "@/lib/vertreter-seite";
import { schrittAuswege, zeigePostfachVersichererHinweis } from "@/lib/einrichtung-auswege";
import { anredeAusVorname } from "@/lib/vorname-anrede";
import { grussName } from "@/lib/vermittler-nennung";
import { leoWillkommen } from "@/lib/leo";
import { Leo } from "@/components/leo";
import { SoArbeitet } from "@/components/so-arbeitet";
import { ladeSoArbeitet } from "@/lib/so-arbeitet-server";
import { ServiceMails } from "@/app/buyer/einstellungen/assistent/service-mails";
import { BeratungsdokuSchalter } from "@/components/beratungsdoku-schalter";
import { VollmachtVersandWahl } from "@/components/vollmacht-versand-wahl";
import { asVollmachtVersand, VERSAND_FRAGE } from "@/lib/maklervollmacht/regeln";
import { BeratungsdokuEinrichtungFrage } from "@/components/beratungsdoku-frage";
import { BD_FRAGE_TEXT, BD_FRAGE_TITEL } from "@/lib/beratungsdoku";
import { serviceMailsDaten } from "@/lib/mail/service-mails-daten";
import { impressumUrlAus } from "@/lib/impressum-fehlt";
import { ErstinfoForm } from "./erstinfo-form";
import { loadErstinfo } from "@/lib/erstinformation";
import { vermittlerStatusLabel } from "@/lib/erstinformation-shared";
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
import { provisionSetupHint } from "@/lib/provision";
import { META_LERNT } from "@/lib/zahlen-tipps";
import Link from "next/link";
import { MONATSBERICHTE_AKTIV } from "@/lib/monatsbericht/aktiv";
import { selfConnectEnabled } from "@/lib/whatsapp/dialog360-partner";
import { ERROR_HELP, FIRMENGERAET, parseConnectPath } from "@/lib/whatsapp/connect-guide";
import { WhatsAppGuide } from "@/components/whatsapp-guide";
import { WaCheckButton, WaPendingRefresh, WaResetButton } from "./wa-check";
import { WaInvited } from "./wa-invited";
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

import { GesellschaftenWahl, LogoZeile, TestleadSelbst } from "./selbst";
import { loadLogoStand } from "@/lib/branding-logo-server";
import { vertriebFuer } from "@/lib/tarifauswahl-server";
import { einrichtungUntertitel, startNochVorne } from "@/lib/einrichtung-untertitel";
import { nowMs } from "@/lib/now";
import { bekannteGesellschaften, gesellschaftName } from "@/lib/tarifkatalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Einrichtung | performancegrowth" };

const dateFmt = (d: Date) =>
  new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "2-digit", month: "long", year: "numeric" }).format(d);

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ gcal?: string; wa?: string; schritt?: string; weg?: string; produkt?: string }> }) {
  const ctx = await einstellungenKontext();
  if (!ctx) redirect("/login");
  if (ctx.teamRole === "advisor") redirect("/buyer");
  const ob = await loadOnboarding({ customerId: ctx.customerId });
  if (!ob) redirect("/buyer");
  // „Nur Leads“ braucht keine Einrichtung (Ole, 30.11.2026, Kuhn sah Kalender, Postfach, Assistent …): auch hier umleiten,
  // nicht nur im Layout (das bei manchen Navigationen nicht neu rendert), und auch, wenn nur das Onboarding-Paket es sagt
  if (ob.package === PPL_NUR_LEADS || (await istNurLeadsKonto(ctx.customerId))) redirect("/buyer/leads");
  const { gcal, wa, schritt, weg, produkt } = await searchParams;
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
    ? await prisma.whatsAppAccount.findUnique({ where: { customerId: ctx.customerId }, select: { status: true, phoneNumber: true, dialog360ChannelId: true, dialog360InviteEmail: true } })
    : null;
  // Unternehmensverifizierung bei Meta (gespeicherter Stand, kein Live-Abruf): im WhatsApp-Schritt, nicht blockierend
  const metaStand = waEnabled ? await ladeMetaVerifizierung(ctx.customerId).catch(() => null) : null;
  // Adresse der Einladung: die des Inhabers (in der Vorschau eines Admins nicht dessen eigene, Ole 20.11.2026)
  const waInhaberEmail = !waEnabled
    ? ctx.email
    : ctx.preview
      ? ((await prisma.user.findFirst({ where: { customerId: ctx.customerId, teamRole: "owner" }, orderBy: { createdAt: "asc" }, select: { email: true } }))?.email ?? ctx.email)
      : ctx.email;
  const has = (k: string) => items.some((i) => i.key === k);
  // Gleiche Reihenfolge wie die Liste oben, die Startseite und die Erinnerungen (SETUP_STEPS)
  const order = [
    "questionnaire",
    ...(software ? ["calendar", "mailbox"] : []),
    "provision",
    ...(software ? ["erstinfo", "assistent"] : []),
    "einwaende",
    ...(software ? ["serviceMails"] : []),
    ...(has("policenGesundheit") ? ["policenGesundheit"] : []),
    ...(kampagnen ? ["metaAccess"] : []),
    ...(waEnabled ? ["whatsapp"] : []),
    ...["bestandImport", "reviewLink", "team"].filter(has),
    "app",
  ];
  const isDone = (k: string) => (k === "app" ? appDone : k === "provision" ? provision.confirmed : done(k));
  // „Später“: zum nächsten offenen Schritt nach diesem
  const laterHref = (k: string) => {
    const next = order.slice(order.indexOf(k) + 1).find((x) => !isDone(x));
    return next ? `/buyer/einrichtung?schritt=${next}#${next}` : "/buyer";
  };
  const showGoogleMail = googleMailFreigegeben();
  let stepNo = 0;
  const nextNo = () => ++stepNo;
  const current = order.find((k) => !isDone(k)) ?? "start";
  // Direkt-Link von der Startseite (?schritt=calendar) klappt diesen Schritt auf.
  const isOpen = (k: string) => current === k || schritt === k;
  const helpUpcoming = ob.helpCallAt && ob.helpCallAt > new Date();
  const slots = !helpUpcoming && !ob.liveAt ? await helpCallSlots().catch(() => []) : [];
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
  // Impressum-Adresse: Pflichtangabe auf den Seiten für Endkunden, geprüft, aber nicht blockierend (Rechtsvorprüfung 16.11.2026)
  const impressumFehlt = !impressumUrlAus(ob.websiteInfo);
  // P8 „So arbeitet Ihr Assistent“ und M9 „Service-Mails in Ihrem Namen“ (beide nur mit Software)
  const soArbeitet = software ? await ladeSoArbeitet(ctx.customerId, produkt) : null;
  // Beratungsdokumentation (Paket B): kein Pflichtschritt, zählt nicht in den Fortschritt. Nie beantwortet: sichtbare
  // Ja/Nein-Frage (Ole, 18.11.2026, „Ja“ empfohlen); danach der Schalter eingeklappt.
  const bdKunde = software ? await prisma.customer.findUnique({ where: { id: ctx.customerId }, select: { beratungsdokuAn: true, beratungsdokuGefragtAt: true } }) : null;
  const bdAn = software ? (bdKunde?.beratungsdokuAn ?? false) : null;
  const bdFragen = software && !bdKunde?.beratungsdokuAn && !bdKunde?.beratungsdokuGefragtAt;
  const mails = software && !done("serviceMails") ? await serviceMailsDaten(ctx.customerId, ctx.userId, ctx.email) : null;
  // Einrichtung ohne Ole (18.11.2026): Logo, Gesellschaften, Testlead selbst
  const [logo, vertrieb, waVerbunden, eiTel] = software
    ? await Promise.all([
        loadLogoStand(ctx.customerId).catch(() => null),
        vertriebFuer(ctx.customerId).catch(() => null),
        prisma.whatsAppAccount.findUnique({ where: { customerId: ctx.customerId }, select: { status: true } }).then((w) => w?.status === "connected"),
        prisma.erstinformation.findUnique({ where: { customerId: ctx.customerId }, select: { telefon: true } }).then((e) => e?.telefon ?? ""),
      ])
    : [null, null, false, ""];
  const alleGesellschaften = bekannteGesellschaften().map((key) => ({ key, name: gesellschaftName(key) }));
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

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader back="/buyer"
        title="Einrichtung"
        subtitle={einrichtungUntertitel(ob, new Date(nowMs()))}
      />

      <Card className="mb-5">
        <div className="p-5">
          {leoGruss ? (
            <div className="mb-4 flex items-center gap-4" data-leo-willkommen>
              <Leo pose="hallo" size={120} wippen className="max-[359px]:h-24 max-[359px]:w-24" />
              <div className="min-w-0">
                <p className="text-lg font-semibold leading-snug">{leoGruss.titel}</p>
                <p className="mt-1 text-[15px] text-[color:var(--muted)]">{leoGruss.text}</p>
              </div>
            </div>
          ) : null}
          <div className="flex items-center justify-between text-sm" data-setup-progress>
            <span className="font-medium">
              {fertig ? "Alles eingerichtet, Sie sind live." : `Einrichtung: ${overall.done} von ${overall.total} erledigt`}
            </span>
            <span className="text-[color:var(--muted)]">{fertig ? "100" : overall.percent} %</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[color:var(--surface-sunken,#f1f5f9)]">
            <div className="h-full rounded-full bg-[color:var(--brand)]" style={{ width: `${fertig ? 100 : overall.percent}%` }} />
          </div>
          {/* Keine zweite Liste der Schritte mehr (UX-Runde 19.11.2026): Die Schritte darunter zeigen Stand und Inhalt,
              der nächste offene ist aufgeklappt und markiert. Am Handy steht er so auf dem ersten Bildschirm. */}
          <p className="mt-3 text-sm text-[color:var(--muted)]">
            {progress.complete ? "Den Rest erledigen wir." : "Ca. 20 bis 30 Minuten für Sie, jederzeit unterbrechbar. Den Rest erledigen wir."}
          </p>
          {!ob.liveAt ? <OurPart ours={progress.ours} startDate={startNochVorne(ob.startDate, new Date(nowMs())) ? ob.startDate : null} /> : null}
        </div>
      </Card>

      <div className="space-y-5">
        {/* Ihre Angaben (Ole, 20.11.2026, bisher „Kurzer Fragebogen“): Name, Telefon, Anschrift, Registernummer einmal am Anfang */}
        <Step n={nextNo()} title="Ihre Angaben" icon={ClipboardList} done={done("questionnaire")} open={isOpen("questionnaire")} id="questionnaire" current={current === "questionnaire"}>
          <p className="mb-4 text-sm text-[color:var(--muted)]">
            {angaben ? "Einmal eintragen, wir übernehmen alles in Erstinformation, Signatur und Nachrichten." : "Nur noch, wie Sie arbeiten möchten:"}
          </p>
          <QuestionnaireForm
            software={software}
            // Ansprache immer aus der echten Einstellung (Ole, 18.11.2026: Fragebogen zeigte „Sie“, gespeichert war „du“)
            initial={{ ...((ob.questionnaire ?? {}) as Record<string, unknown>), ansprache: kundeBasis?.leadAddress === "du" ? "du" : "sie" } as unknown as Record<string, never>}
            formate={await loadTerminFormate(ctx.customerId)}
            readOnly={readOnly}
            angaben={angaben}
            allianz={allianz}
            videoRoomUrl={calendar.videoRoomUrl}
          />
        </Step>

        {software ? (
          <Step n={nextNo()} title="Kalender und freie Zeiten" icon={CalendarDays} done={done("calendar")} open={isOpen("calendar")} id="calendar" current={current === "calendar"}>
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
          </Step>
        ) : null}

        {software ? (
          <Step n={nextNo()} title="E-Mail-Postfach verbinden" icon={Mail} done={done("mailbox")} open={isOpen("mailbox")} id="mailbox" current={current === "mailbox"}>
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
          </Step>
        ) : null}

        <Step n={nextNo()} title="Provisionen prüfen (1 Minute)" icon={Percent} done={provision.confirmed} open={isOpen("provision")} id="provision" current={current === "provision"}>
          {/* Typ aus dem angenommenen Angebot bekannt → nicht mehr danach fragen. */}
          <p className="text-sm text-[color:var(--muted)]">{provisionSetupHint(provision.typ, !!ob.offerId)}</p>
          {/* Rückmeldung an Meta (lib/capi) */}
          <p className="mt-2 text-sm text-[color:var(--muted)]">{META_LERNT}</p>
          <VideoHint url={video("provision")} />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link href="/buyer/provisionen" className={buttonClass("secondary", "md")}>
              Provisionen ansehen
            </Link>
            {!provision.confirmed ? <SkipButton kind="provision" readOnly={readOnly} label="Passt so" primary /> : null}
          </div>
          {software && vertrieb ? <GesellschaftenWahl alle={alleGesellschaften} gewaehlt={vertrieb.vertrieb.gesellschaften} readOnly={!!ctx.demo} vermittlerTyp={vermittlerTyp} /> : null}
        </Step>

        {software && erstinfo ? (
          <Step n={nextNo()} title="Erstinformation für Ihre Leads" icon={FileText} done={done("erstinfo")} open={isOpen("erstinfo")} id="erstinfo" current={current === "erstinfo"}>
            <p className="mb-3 text-sm text-[color:var(--muted)]">
              Pflicht beim ersten Kontakt (§ 15 VersVermV): Ihr Assistent schickt sie jedem neuen Lead als PDF, Sie bestätigen die Angaben nur einmal.
            </p>
            {erstinfo.vollstaendig ? (
              <div className="mb-3 rounded-[var(--radius-md)] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" data-erstinfo-fertig>
                Ihre Erstinformation ist fertig: {vermittlerStatusLabel(erstinfo.status)}
                {erstinfo.registerNummer ? `, Registernummer ${erstinfo.registerNummer}` : ""}
                {erstinfo.fileName ? ", eigenes PDF hinterlegt" : ", aus Ihren Angaben erstellt"}.{impressumFehlt ? "" : " Sie müssen nichts tun."}
              </div>
            ) : (
              <p className="mb-4 rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-erstinfo-warnung>
                Es fehlt noch: {erstinfo.fehlt.join(", ")}.
              </p>
            )}
            {impressumFehlt ? (
              <div className="mb-4 rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-impressum-fehlt>
                <p className="mb-3">Tragen Sie Ihr Impressum ein, sonst zeigen Ihre Seiten für Kunden nur die Erstinformation als Anbieterangaben.</p>
                <ImpressumUrlForm readOnly={readOnly} />
              </div>
            ) : null}
            {erstinfo.vollstaendig ? (
              <details className="text-sm">
                <summary className="cursor-pointer font-medium text-[color:var(--brand)]">Angaben ändern</summary>
                <div className="mt-3">
                  <ErstinfoForm
                    initial={{ status: erstinfo.status, registerNummer: erstinfo.registerNummer, fileName: erstinfo.fileName, daten: erstinfo.daten, anrede: erstinfo.anrede }}
                    impressum={erstinfo.impressum}
                    confirmed
                    readOnly={readOnly}
                  />
                </div>
              </details>
            ) : (
              <ErstinfoForm
                initial={{ status: erstinfo.status, registerNummer: erstinfo.registerNummer, fileName: erstinfo.fileName, daten: erstinfo.daten, anrede: erstinfo.anrede }}
                impressum={erstinfo.impressum}
                confirmed={!!erstinfo.bestaetigtAt}
                readOnly={readOnly}
              />
            )}
            {erstinfo.token ? (
              <p className="mt-4 text-sm text-[color:var(--muted)]">
                So sehen Ihre Leads sie:{" "}
                <a href={`/erstinformation/${erstinfo.token}/pdf`} target="_blank" rel="noreferrer" className="font-medium text-[color:var(--brand)] underline">
                  PDF öffnen
                </a>
              </p>
            ) : null}
            <div className="mt-3">
              <DatenschutzUrlForm readOnly={readOnly} initial={((ob.websiteInfo as { privacyUrl?: string | null } | null)?.privacyUrl ?? null) || null} />
            </div>
            {logo ? <LogoZeile dataUri={logo.dataUri} bestaetigt={logo.bestaetigt} readOnly={readOnly} /> : null}
          </Step>
        ) : null}

        {soArbeitet ? (
          <Step n={nextNo()} title="So arbeitet Ihr Assistent" icon={Route} done={done("assistent")} open={isOpen("assistent")} id="assistent" current={current === "assistent"}>
            <SoArbeitet d={soArbeitet} produktHref={(p) => `/buyer/einrichtung?schritt=assistent&produkt=${encodeURIComponent(p)}#assistent`} />
            {!done("assistent") ? <WeiterButton kind="gesehen:assistent" next={laterHref("assistent")} readOnly={readOnly} /> : null}
          </Step>
        ) : null}

        <Step n={nextNo()} title="Einwände im Termin (3 Minuten)" icon={MessageCircleQuestion} done={done("einwaende")} open={isOpen("einwaende")} id="einwaende" current={current === "einwaende"}>
          <p className="text-sm text-[color:var(--muted)]">Eine Seite mit vier Schritten und den Sätzen dazu. Bitte vor dem ersten Termin lesen und einprägen.</p>
          <a href="/anleitung/einwand-merkblatt.pdf" target="_blank" rel="noopener noreferrer" className={`mt-3 ${buttonClass("secondary", "md")}`}>
            <FileText className="h-4 w-4" /> Merkblatt öffnen
          </a>
          {!done("einwaende") ? <WeiterButton kind="gesehen:einwaende" next={laterHref("einwaende")} readOnly={readOnly} /> : null}
        </Step>

        {software ? (
          <Step n={nextNo()} title="Service-Mails in Ihrem Namen" icon={Mail} done={done("serviceMails")} open={isOpen("serviceMails")} id="serviceMails" current={current === "serviceMails"}>
            {mails ? (
              <ServiceMails {...mails} canEdit={!readOnly} weiterHref={laterHref("serviceMails")} />
            ) : (
              <p className="text-sm text-[color:var(--muted)]" data-service-mails-fertig>
                {ob.customer.mailFeaturesOff ? "E-Mail-Funktionen sind aus: Sie kopieren die Texte im Kontakt oder öffnen sie im eigenen Mailprogramm." : "Eingerichtet: Terminbestätigung und Erinnerungen gehen in Ihrem Namen raus."}{" "}
                <Link href="/buyer/einstellungen/assistent#mails" className="font-medium text-[color:var(--brand)] underline">
                  Ändern unter Einstellungen → Assistent
                </Link>
              </p>
            )}
          </Step>
        ) : null}

        {has("policenGesundheit") ? (
          <Step n={nextNo()} title="Kranken, BU und Leben" icon={ShieldCheck} done={done("policenGesundheit")} open={isOpen("policenGesundheit")} id="policenGesundheit" current={current === "policenGesundheit"}>
            {done("policenGesundheit") && !gesundheitAn ? (
              <p className="text-sm text-[color:var(--muted)]">Übersprungen. Freischalten können Sie jederzeit unter Einstellungen.</p>
            ) : (
              <PolicenFreischaltungKarte
                ctx={ctx}
                ort="einstellungen"
                className="-mx-5 -my-4"
                ohneKopf
                leer={
                  <p className="text-sm text-[color:var(--muted)]" data-policen-gesundheit-leer>
                    {ctx.preview
                      ? "Das schaltet der Inhaber mit seinem eigenen Login frei (mit Zwei-Faktor-Anmeldung), nicht in der Kundenansicht."
                      : "Policen aus Kranken, BU und Leben schalten wir für Sie frei, sobald die geschützte Ablage bereit ist. Sie müssen jetzt nichts tun."}
                  </p>
                }
              />
            )}
            {!done("policenGesundheit") ? <StepExits laterHref={laterHref("policenGesundheit")} readOnly={readOnly} skips={[{ kind: "skip:policenGesundheit:nicht_noetig", label: "Brauche ich nicht" }]} /> : null}
          </Step>
        ) : null}

        {bdFragen ? (
          <section
            id="beratungsdoku"
            className="overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-md)]"
            data-einrichtung-frage="beratungsdoku"
          >
            <div className="flex items-start gap-2.5 px-5 pb-3 pt-3.5">
              <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--brand)]" />
              <div className="min-w-0 flex-1">
                <h2 className="text-[15px] font-semibold tracking-tight">{BD_FRAGE_TITEL}</h2>
                <p className="mt-0.5 text-sm text-[color:var(--muted)]">{BD_FRAGE_TEXT}</p>
              </div>
            </div>
            <BeratungsdokuEinrichtungFrage darf={!readOnly} />
          </section>
        ) : bdAn !== null ? (
          <details
            id="beratungsdoku"
            open={schritt === "beratungsdoku"}
            className="group overflow-hidden rounded-[var(--radius-lg)] border border-dashed border-[color:var(--border)] bg-[color:var(--surface)] [&>summary::-webkit-details-marker]:hidden"
            data-einrichtung-optional="beratungsdoku"
          >
            <summary className="flex cursor-pointer items-center gap-2.5 px-5 py-3.5 group-open:border-b group-open:border-[color:var(--border)]">
              <ClipboardCheck className="h-4 w-4 shrink-0 text-[color:var(--muted)]" />
              <span className="flex-1 text-[15px] font-semibold tracking-tight">Beratungsdokumentation</span>
              <span className="text-xs font-medium text-[color:var(--muted)]">{bdAn ? "an" : "aus"}</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-[color:var(--muted)] transition group-open:rotate-180" />
            </summary>
            <BeratungsdokuSchalter an={bdAn} darf={!readOnly} />
          </details>
        ) : null}

        {makler && software ? (
          vvVersand ? (
            <details
              id="maklervollmacht"
              open={schritt === "maklervollmacht"}
              className="group overflow-hidden rounded-[var(--radius-lg)] border border-dashed border-[color:var(--border)] bg-[color:var(--surface)] [&>summary::-webkit-details-marker]:hidden"
              data-einrichtung-optional="maklervollmacht"
            >
              <summary className="flex cursor-pointer items-center gap-2.5 px-5 py-3.5 group-open:border-b group-open:border-[color:var(--border)]">
                <FileSignature className="h-4 w-4 shrink-0 text-[color:var(--muted)]" />
                <span className="flex-1 text-[15px] font-semibold tracking-tight">Maklervollmacht</span>
                <span className="text-xs font-medium text-[color:var(--muted)]">{vvVersand === "app" ? "die App schickt sie" : "eigene Vollmacht"}</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-[color:var(--muted)] transition group-open:rotate-180" />
              </summary>
              <div className="p-5">
                <VollmachtVersandWahl wert={vvVersand} darf={!readOnly} />
              </div>
            </details>
          ) : (
            <section
              id="maklervollmacht"
              className="overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-md)]"
              data-einrichtung-frage="maklervollmacht"
            >
              <div className="flex items-start gap-2.5 px-5 pb-3 pt-3.5">
                <FileSignature className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--brand)]" />
                <h2 className="min-w-0 flex-1 text-[15px] font-semibold tracking-tight">{VERSAND_FRAGE}</h2>
              </div>
              <div className="px-5 pb-4">
                <VollmachtVersandWahl wert={null} darf={!readOnly} />
              </div>
            </section>
          )
        ) : null}

        {kampagnen ? (
        <Step n={nextNo()} title="Meta freigeben (Werbekonto und Seite)" icon={KeyRound} done={done("metaAccess")} open={isOpen("metaAccess")} id="metaAccess" current={current === "metaAccess"}>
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
        </Step>
        ) : null}

        {waEnabled ? (
          <Step n={nextNo()} title="WhatsApp verbinden" icon={MessageCircle} done={done("whatsapp")} open={isOpen("whatsapp") || !!wa || !!weg || (metaStand === "offen" && current === "start")} id="whatsapp" current={current === "whatsapp"}>
            <VideoHint url={video("whatsapp")} />
            <WhatsAppStep wa={wa} weg={weg} account={waAccount} done={done("whatsapp")} readOnly={readOnly} email={waAccount?.dialog360InviteEmail ?? waInhaberEmail} hilfeSchritt={kampagnen ? "metaAccess" : "whatsapp"} />
            {done("whatsapp") ? <MetaVerifizierungSchritt stand={metaStand} /> : null}
            {kampagnen ? null : hilfeBox}
            {!done("whatsapp") ? (
              <StepExits
                laterHref={laterHref("whatsapp")}
                readOnly={readOnly}
                skips={schrittAuswege("whatsapp", { makler })}
              />
            ) : null}
          </Step>
        ) : null}

        {has("bestandImport") ? (
          <Step n={nextNo()} title="Kundenliste hochladen" icon={Upload} done={done("bestandImport")} open={isOpen("bestandImport")} id="bestandImport" current={current === "bestandImport"}>
            <p className="text-sm text-[color:var(--muted)]">
              Für Ihre Bestandskunden-Kampagnen: Laden Sie Ihre Kundenliste als Excel oder CSV hoch. Die App erkennt die Spalten und zeigt vorher eine Vorschau.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link href="/buyer/bestand/import" className={buttonClass("primary", "md")}>
                Kundenliste hochladen
              </Link>
            </div>
            {!done("bestandImport") ? <StepExits laterHref={laterHref("bestandImport")} readOnly={readOnly} skips={[{ kind: "skip:bestandImport:spaeter", label: "Mache ich später selbst" }]} /> : null}
          </Step>
        ) : null}

        {has("reviewLink") ? (
          <Step n={nextNo()} title="Google-Bewertungslink hinterlegen" icon={Star} done={done("reviewLink")} open={isOpen("reviewLink")} id="reviewLink" current={current === "reviewLink"}>
            <p className="text-sm text-[color:var(--muted)]">
              Für Empfehlungen und Bewertungen: Mit Ihrem Link „Bewertung schreiben“ aus dem Google-Unternehmensprofil bittet die App zufriedene Kunden um eine Bewertung.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link href="/buyer/empfehlungen" className={buttonClass("primary", "md")}>
                Link hinterlegen
              </Link>
            </div>
            {!done("reviewLink") ? (
              <StepExits laterHref={laterHref("reviewLink")} readOnly={readOnly} skips={[{ kind: "skip:reviewLink:nicht_noetig", label: "Ich habe kein Google-Profil" }]} />
            ) : null}
          </Step>
        ) : null}

        {has("team") ? (
          <Step n={nextNo()} title="Team einladen" icon={Users} done={done("team")} open={isOpen("team")} id="team" current={current === "team"}>
            <p className="text-sm text-[color:var(--muted)]">Laden Sie Ihre Berater ein. Jeder bekommt einen eigenen Login und sieht nur seine Leads.</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link href="/buyer/team" className={buttonClass("primary", "md")}>
                Berater einladen
              </Link>
            </div>
            {!done("team") ? <StepExits laterHref={laterHref("team")} readOnly={readOnly} skips={[{ kind: "skip:team:spaeter", label: "Mache ich später" }]} /> : null}
          </Step>
        ) : null}

        {/* Letzter Schritt (Ole, 24.11.2026): iPhone-App aus dem App Store, erledigt mit der ersten Anmeldung in der App
            oder „Ich habe kein iPhone“ (components/iphone-app.tsx, lib/app-store-server.ts) */}
        <Step n={nextNo()} title="App aufs Handy" icon={Smartphone} done={appDone} open={isOpen("app")} id="app" current={current === "app"}>
          <VideoHint url={video("app")} />
          <IphoneAppSchritt geraet={geraet} appUrl={appHost()} readOnly={readOnly} angemeldet={appAngemeldet} />
        </Step>

        {/* „Start“ ohne Nummer: kein eigener Schritt des Kunden, die Zählung oben („x von y“) passt so zu den Nummern */}
        <Step title="Start" icon={Rocket} done={!!ob.liveAt} open={current === "start"} current={current === "start" && !ob.liveAt}>
          {software && waVerbunden && !ob.liveAt ? (
            <div className="mb-4">
              <TestleadSelbst phone={eiTel} readOnly={readOnly} schonGetestet={!!ob.testLeadAt} />
            </div>
          ) : null}
          {kampagnen ? (
            <>
              <p className="text-sm text-[color:var(--muted)]">
                {startNochVorne(ob.startDate, new Date(nowMs())) ? `Am ${dateFmt(ob.startDate)} ` : "Zum Start "}
                gehen die Anzeigen live.{" "}
                {software && waVerbunden
                  ? "Neue Leads bekommen innerhalb weniger Minuten eine WhatsApp-Nachricht und können direkt einen Termin buchen."
                  : software
                    ? "Jeder neue Lead steht sofort in Ihrer App. Sobald WhatsApp verbunden ist, schreibt Ihr Assistent ihn innerhalb weniger Minuten an."
                  : "Jeder neue Lead kommt sofort per E-Mail und steht hier im Kundenbereich unter „Leads“."}
              </p>
              <p className="mt-2 text-sm text-[color:var(--muted)]">
                Ihr Werbebudget können Sie jederzeit selbst anpassen:{" "}
                <Link href="/buyer/wachstum#budget" className="font-medium text-[color:var(--brand)] underline">
                  Budget ändern
                </Link>
              </p>
            </>
          ) : (
            <p className="text-sm text-[color:var(--muted)]" data-start-ppl>
              {startNochVorne(ob.startDate, new Date(nowMs())) ? `Ab ${dateFmt(ob.startDate)} ` : "Ab dem Start "}
              bekommt jeder Lead, den Sie per Pay-per-Lead bestellen, innerhalb weniger Minuten eine WhatsApp-Nachricht und kann direkt einen Termin buchen. Leads bestellen Sie
              unter <b>Wachstum → Leads bestellen</b>.
            </p>
          )}
{MONATSBERICHTE_AKTIV ? (
          <p className="mt-2 text-sm text-[color:var(--muted)]" data-start-monatsbericht>
            Anfang jedes Monats bekommen Sie Ihren Monatsbericht per E-Mail: Leads, Termine, Abschlüsse und Gewinn im Vergleich zum Vormonat. Alle Berichte finden
            Sie unter{" "}
            <Link href="/buyer/zahlen#monatsberichte" className="font-medium text-[color:var(--brand)] underline">
              Zahlen → Monatsberichte
            </Link>
            .
          </p>
          ) : null}
        </Step>
      </div>
      {/* Einführungsvideo unter den Schritten, damit am Handy der nächste Schritt auf den ersten Bildschirm passt (UX-Runde 19.11.2026) */}
      {newUi && !readOnly ? (
        <p className="mt-5 text-sm">
          <Link href="/buyer/einfuehrung" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-[color:var(--brand)]" data-einrichtung-video>
            <PlayCircle className="h-4 w-4" /> So arbeiten Sie mit der Software: Einführungsvideo (ca. 4 Minuten)
          </Link>
        </p>
      ) : null}
    </main>
  );
}

/** Unser Teil der Einrichtung – nur zur Info, zählt nicht in den Fortschritt des Kunden. */
function OurPart({ ours, startDate }: { ours: { key: string; done: boolean }[]; startDate: Date | null }) {
  const short = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "numeric", month: "long" });
  const label = (k: string) =>
    k === "whatsapp" ? "WhatsApp verbinden" : k === "campaign" ? "Kampagne & Leadformular" : k === "testLead" ? "Testlead" : startDate ? `Start am ${short.format(startDate)}` : "Start";
  return (
    <div className="mt-4 border-t border-[color:var(--border)] pt-3 text-sm">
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

function Step({
  n,
  title,
  icon: Icon,
  done,
  open,
  id,
  current = false,
  children,
}: {
  /** Nächster offener Schritt: hervorgehoben mit „Als Nächstes“ (UX-Runde 19.11.2026). */
  current?: boolean;
  id?: string;
  /** Nummer; ohne Nummer (z. B. „Start“) zählt der Schritt nicht zu „x von y erledigt“ */
  n?: number;
  title: string;
  icon: typeof Rocket;
  done: boolean;
  /** Nur der nächste offene Schritt ist aufgeklappt. */
  open: boolean;
  children: React.ReactNode;
}) {
  // Erledigte Schritte sind zugeklappt (antippen zum Ansehen), offene aufgeklappt.
  return (
    <details
      id={id}
      open={open}
      data-schritt-aktuell={current ? "" : undefined}
      className={`group scroll-mt-20 overflow-hidden rounded-[var(--radius-lg)] border bg-[color:var(--surface)] shadow-[var(--shadow-md)] [&>summary::-webkit-details-marker]:hidden ${current ? "border-[color:var(--brand)] ring-2 ring-[color:var(--brand)]/15" : "border-[color:var(--border)]"}`}
    >
      <summary className="flex cursor-pointer items-center gap-2.5 px-5 py-3.5 group-open:border-b group-open:border-[color:var(--border)]">
        {done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" /> : <Icon className="h-4 w-4 shrink-0 text-[color:var(--muted)]" />}
        <span className={`flex-1 text-[15px] font-semibold tracking-tight ${done ? "text-[color:var(--muted)]" : ""}`}>
          {n ? `${n}. ` : ""}{title}
        </span>
        {done ? <span className="text-xs font-semibold text-emerald-700">erledigt</span> : current ? <span className="text-xs font-semibold text-[color:var(--brand)]">Als Nächstes</span> : null}
        <ChevronDown className="h-4 w-4 shrink-0 text-[color:var(--muted)] transition group-open:rotate-180" />
      </summary>
      <div className="p-5">{children}</div>
    </details>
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
}: {
  email: string;
  /** Schritt mit dem Hilfetermin (Pay-per-Lead + Software: ohne Schritt „Meta freigeben“) */
  hilfeSchritt?: string;
  wa?: string;
  weg?: string;
  account: { status: string; phoneNumber: string | null; dialog360ChannelId: string | null } | null;
  done: boolean;
  readOnly: boolean;
}) {
  const invitedNow = !done && account?.status === "invited";
  // Bei offener Einladung erklärt der Schritt selbst alles, die grüne Meldung wäre doppelt.
  const msg = wa && !(wa === "invited" && invitedNow) ? WA_MESSAGES[wa] : undefined;
  const pending = !done && account?.status === "pending" && !!account.dialog360ChannelId;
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
            Über diese Nummer schreibt Ihr Assistent neuen Leads in Ihrem Namen. Das Verbinden machen Sie einmal, es dauert etwa 10 Minuten.
          </p>
          {/* Erst die Nummer wählen, dann die passende Liste (WhatsAppGuide, Usability-Check 25.11.2026) */}
          <WhatsAppGuide initialPath={parseConnectPath(weg)} readOnly={readOnly} inviteEmail={email || undefined} helpHref={`/buyer/einrichtung?schritt=${hilfeSchritt}#hilfetermin`} />
          <WaCheckButton readOnly={readOnly} />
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
