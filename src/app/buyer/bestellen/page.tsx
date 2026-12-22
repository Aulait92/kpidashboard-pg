import { redirect } from "next/navigation";
import { CreditCard, Package } from "lucide-react";
import { PageHeader } from "@/components/buyer-shell";
import { Badge, Button, Card, CardHeader } from "@/components/ui";
import { getBuyerContext } from "@/lib/buyer-context";
import { prisma } from "@/lib/prisma";
import { fmtWeek, monthRange, weekRange } from "@/lib/ppl/periods";
import { offeneErsatzleads, openCredits } from "@/lib/ppl/storno";
import { quotaFor } from "@/lib/ppl/engine";
import { MIN_ORDER } from "@/lib/ppl/orders";
import { bruttoJeLead, effektiveSteuer, isSteuer, STEUERFREI_PREISHINWEIS, type Steuer } from "@/lib/ppl/steuer";
import { OrderForm } from "./order-form";
import { paymentSetupAction, toggleAutoRenewAction } from "./actions";
import { ZahlartAuswahl } from "@/components/zahlart-auswahl";
import { partnerBezuege, ZAHLER_SELECT } from "@/lib/ppl/bestellkonto";
import { PipedriveKarte } from "./pipedrive-karte";
import { ZahlungOffenKarte } from "./zahlung-offen-karte";
import { bankVerbindung, zahlungOffen, zahlungsAnsicht } from "@/lib/ppl/zahlung-alternativ";
import { bestellungOhnePruefung } from "@/lib/ppl/erste-woche-shared";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bestellen | performancegrowth" };

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
// Bruttopreise anzeigen (Ole, 19.11.2026); gespeichert wird netto, Stripe rechnet die USt. dazu. Steuerfreie Leads
// (§ 4 Nr. 11 UStG, Ole 20.11.2026): brutto = netto, mit Hinweis.
const brutto = (netto: number, steuer: Steuer) => eur(bruttoJeLead(netto, steuer));
const STATUS: Record<string, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  paid: { label: "bezahlt", tone: "success" },
  processing: { label: "Lastschrift läuft", tone: "success" },
  open: { label: "Zahlung offen", tone: "warning" },
  failed: { label: "Zahlung fehlgeschlagen", tone: "danger" },
  ueberweisung: { label: "Überweisung ausstehend", tone: "warning" },
  cancelled: { label: "storniert", tone: "neutral" },
  wartet: { label: "wird vorbereitet", tone: "warning" },
};

export default async function OrderPage({ searchParams }: { searchParams: Promise<{ zahlung?: string }> }) {
  const ctx = await getBuyerContext();
  if (!ctx) redirect("/login");
  if (ctx.teamRole === "advisor") redirect("/buyer");
  const { zahlung } = await searchParams;
  const [own, customer, partner] = await Promise.all([
    prisma.leadSubscription.findMany({
      where: { customerId: ctx.customerId, active: true, delivery: { in: ["app", "app_pdf", "pipedrive"] } },
      include: { customer: { select: { id: true, name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.customer.findUnique({ where: { id: ctx.customerId }, select: { ...ZAHLER_SELECT, bestelltUeber: { select: ZAHLER_SELECT } } }),
    // Bestellkonto (Ole, 22.11.2026, lib/ppl/bestellkonto.ts): Hauptkunde bestellt und zahlt für seine Vertriebspartner
    partnerBezuege(ctx.customerId),
  ]);
  const subs = [...own, ...partner];
  // Lieferung in Pipedrive (lib/ppl/pipedrive.ts): Verbindung des eigenen Kontos, Token wird nie geladen
  const mitPipedrive = own.some((s) => s.delivery === "pipedrive");
  const pipedrive = mitPipedrive
    ? await prisma.pipedriveVerbindung.findUnique({ where: { customerId: ctx.customerId }, select: { pipelineName: true, stageNeuName: true, stageNeuId: true, stageReklamationId: true, status: true, fehler: true } })
    : null;
  const istHauptkunde = partner.length > 0 || (await prisma.customer.count({ where: { bestelltUeberId: ctx.customerId } })) > 0;
  // Vertriebspartner eines Hauptkunden: sieht seine Lieferungen, bestellt aber nicht selbst
  const bestelltVon = customer?.bestelltUeber?.name ?? null;
  if (!subs.length && !istHauptkunde) redirect("/buyer");
  const zahlerReg = (customerId: string) => (customerId === ctx.customerId ? (customer?.bestelltUeber ?? customer) : customer);
  const { hasPaymentMethod, billingEnabled } = await import("@/lib/billing");
  const hasPm = !bestelltVon && billingEnabled() ? await hasPaymentMethod(customer?.stripeCustomerId ?? null).catch(() => false) : false;
  const now = new Date();
  const thisWeek = weekRange(now);
  const nextWeek = weekRange(now, 1);
  // Abbuchung fehlgeschlagen: Karte oder Überweisung (lib/ppl/zahlung-alternativ.ts)
  const bank = bankVerbindung();

  const cards = await Promise.all(
    subs.map(async (s) => {
      const [current, next, credits] = await Promise.all([
        prisma.leadOrder.findUnique({ where: { subscriptionId_periodStart: { subscriptionId: s.id, periodStart: thisWeek.start } } }),
        prisma.leadOrder.findUnique({ where: { subscriptionId_periodStart: { subscriptionId: s.id, periodStart: nextWeek.start } } }),
        openCredits(s.id),
      ]);
      const range = s.period === "week" ? thisWeek : s.period === "month" ? monthRange(now) : { start: s.startDate ?? new Date(0), end: new Date(8.64e15) };
      const where = s.period === "week" ? { orderId: current?.id ?? "-" } : { subscriptionId: s.id, deliveredAt: { gte: range.start, lt: range.end } };
      const [delivered, stornos] = await Promise.all([
        prisma.lead.count({ where }),
        prisma.lead.count({ where: { ...where, stornoState: { in: ["approved", "review"] } } }),
      ]);
      const quota = s.period === "week" ? (current?.quantity ?? 0) : (s.goal ?? s.testQuantity ?? 0);
      // Nachlieferung (Ole, 24.11.2026): offene Ersatzleads und Reste aus Vorwochen
      const ersatzOffen = s.stornoErsatz ? await offeneErsatzleads(s.id) : 0;
      const q = s.stornoErsatz && s.period === "week" ? await quotaFor(s, now) : null;
      const laufendOffen = current && ["paid", "processing"].includes(current.status) ? Math.max(0, current.quantity - delivered) : 0;
      // Kostenlose Leads (freiLeads, z. B. Ausgleich früherer Stornos) gehen nach dem Bezahlten raus
      const freiOffen = s.freiLeads ? Math.max(0, s.freiLeads - (await prisma.lead.count({ where: { subscriptionId: s.id, freiLead: true, isTest: false } }))) : 0;
      const vorwochenOffen = q ? Math.max(0, q.quota - q.delivered - ersatzOffen - laufendOffen - (q.frei ? freiOffen : 0)) : 0;
      return { s, current, next, credits, delivered, stornos, quota, ersatzOffen, vorwochenOffen, freiOffen };
    }),
  );

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
      {istHauptkunde && !own.length ? (
        // Reines Bestellkonto: diese Seite ist die einzige, kein Zurück
        <PageHeader title="Leads bestellen" subtitle="Für Ihre Vertriebspartner. Im Voraus bezahlt, geliefert direkt in das Konto des Partners." />
      ) : (
        <PageHeader back="/buyer/wachstum" title="Leads bestellen" subtitle={bestelltVon ? `Ihre Leads bestellt ${bestelltVon} für Sie.` : "Exklusive Leads, im Voraus bezahlt. Geliefert wird sofort nach Eingang."} />
      )}
      <div className="space-y-5">
        {istHauptkunde && !subs.length ? (
          <Card>
            <p className="p-5 text-sm">Für Ihre Vertriebspartner ist noch kein Bezug eingerichtet. Wir richten ihn ein und melden uns bei Ihnen.</p>
          </Card>
        ) : null}
        {zahlung === "ok" ? (
          <div className="rounded-[var(--radius-md)] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">Zahlungsart ist hinterlegt. Jetzt können Sie bestellen.</div>
        ) : null}
        {!hasPm && !bestelltVon && subs.length ? (
          <Card>
            <div className="space-y-4 p-5">
              <div className="flex items-center gap-3">
                <CreditCard className="h-5 w-5 shrink-0 text-[color:var(--brand)]" />
                <p className="min-w-0 flex-1 text-sm">Für Bestellungen brauchen wir einmalig eine Zahlungsart.</p>
              </div>
              <form action={paymentSetupAction} className="max-w-md space-y-4">
                <ZahlartAuswahl hint="Sofort bestätigt, danach wird je Bestellung automatisch abgebucht." />
                <Button type="submit" variant="primary" size="md">Zahlungsart hinterlegen</Button>
              </form>
            </div>
          </Card>
        ) : null}

        {mitPipedrive ? (
          <PipedriveKarte
            verbunden={!!pipedrive?.stageNeuId}
            pipelineName={pipedrive?.pipelineName ?? null}
            stufe={pipedrive?.stageNeuName ?? "Neuer Tierlead"}
            fehler={pipedrive?.status === "fehler" ? (pipedrive.fehler ?? "Verbindung prüfen") : null}
            reklamationsstufe={!!pipedrive?.stageReklamationId}
            disabled={ctx.preview || ctx.teamRole !== "owner"}
          />
        ) : null}

        {cards.map(({ s, current, next, credits, delivered, stornos, quota, ersatzOffen, vorwochenOffen, freiOffen }) => {
          const pct = quota ? Math.min(100, Math.round((delivered / quota) * 100)) : 0;
          const price = Number(s.price);
          const steuer = effektiveSteuer(s, zahlerReg(s.customerId)).steuer;
          const frei = steuer === "steuerfrei_4_11";
          const fuerPartner = s.customerId !== ctx.customerId;
          const offeneZahlung = [current, next].find((o) => zahlungOffen(o?.status)) ?? null;
          const zahlungAnsicht = zahlungsAnsicht(offeneZahlung, bank);
          return (
            <Card key={s.id}>
              <CardHeader
                title={fuerPartner ? s.customer.name : (s.label ?? s.productKey)}
                icon={Package}
                actions={
                  <span className="text-right text-sm text-[color:var(--muted)]">
                    {brutto(price, steuer)} je Lead
                    {frei ? <span className="block text-xs">{STEUERFREI_PREISHINWEIS}</span> : null}
                  </span>
                }
              />
              <div className="space-y-4 px-5 pb-5 pt-4 text-sm">
                {fuerPartner ? <p className="text-[color:var(--muted)]">{s.label ?? s.productKey}</p> : null}
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">
                      {s.period === "week" ? `Diese Woche (${fmtWeek(thisWeek.start)})` : s.period === "month" ? "Dieser Monat" : "Kontingent"}
                    </span>
                    {current ? <Badge tone={STATUS[current.status]?.tone ?? "neutral"}>{STATUS[current.status]?.label ?? current.status}</Badge> : null}
                  </div>
                  {quota ? (
                    <>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[color:var(--surface-sunken,#f1f5f9)]">
                        <div className="h-full rounded-full bg-[color:var(--brand)]" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="mt-1.5 text-[color:var(--muted)]">
                        <b className="text-[color:var(--foreground)]">{delivered} von {quota}</b> geliefert{stornos ? ` · ${stornos} storniert` : ""}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-[color:var(--muted)]">Für diese Woche ist nichts bestellt.</p>
                  )}
                </div>

                {credits.amount > 0 ? (
                  <p className="rounded-[var(--radius-sm)] bg-emerald-50 px-3 py-2 text-emerald-900">
                    Gutschrift {brutto(credits.amount, steuer)} aus {credits.leadIds.length} Storno(s) wird mit der nächsten Bestellung verrechnet.
                  </p>
                ) : null}

                {ersatzOffen > 0 || vorwochenOffen > 0 || freiOffen > 0 ? (
                  <p className="rounded-[var(--radius-sm)] bg-emerald-50 px-3 py-2 text-emerald-900" data-nachlieferung>
                    Wir liefern nach:{" "}
                    {[
                      ersatzOffen > 0 ? `${ersatzOffen} ${ersatzOffen === 1 ? "Ersatzlead" : "Ersatzleads"} für Reklamationen, kostenlos` : null,
                      vorwochenOffen > 0 ? `${vorwochenOffen} ${vorwochenOffen === 1 ? "Lead" : "Leads"} aus früheren Bestellungen` : null,
                      freiOffen > 0 ? `${freiOffen} ${freiOffen === 1 ? "Lead" : "Leads"} kostenlos zusätzlich` : null,
                    ]
                      .filter(Boolean)
                      .join(" und ")}
                    .
                  </p>
                ) : null}

                {s.period !== "week" && fuerPartner ? (
                  <p className="border-t border-[color:var(--border)] pt-4 text-[color:var(--muted)]" data-festes-kontingent>
                    Läuft noch als festes Kontingent. Sobald wir auf Wochenbestellung umstellen, bestellen Sie hier selbst.
                  </p>
                ) : null}

                {s.period === "week" && bestelltVon ? (
                  <p className="border-t border-[color:var(--border)] pt-4 text-[color:var(--muted)]" data-bestellt-von>
                    {next && ["paid", "processing"].includes(next.status)
                      ? `Nächste Woche (${fmtWeek(nextWeek.start)}): ${next.quantity} Leads bestellt von ${bestelltVon}.`
                      : `Bestellungen für nächste Woche gibt ${bestelltVon} auf.`}
                  </p>
                ) : s.period === "week" ? (
                  <div className="border-t border-[color:var(--border)] pt-4">
                    {offeneZahlung && zahlungAnsicht ? (
                      <ZahlungOffenKarte
                        orderId={offeneZahlung.id}
                        ansicht={zahlungAnsicht}
                        naechsteWoche={offeneZahlung === next}
                        disabled={ctx.preview || ctx.teamRole !== "owner"}
                      />
                    ) : [current, next].find((o) => o?.status === "wartet") ? (
                      // Erste Woche aus dem Angebot (lib/ppl/erste-woche.ts): wartet auf Registerprüfung bzw. Zahlungsart
                      <p className="text-[color:var(--muted)]" data-erste-woche-wartet>
                        <b className="text-[color:var(--foreground)]">{[current, next].find((o) => o?.status === "wartet")!.quantity} Leads vorgemerkt.</b>{" "}
                        {/* Kindersparplan ohne Registerprüfung (Ole, 22.12.2026): wartet nur auf die Zahlungsart */}
                        {bestellungOhnePruefung({ productKey: s.productKey, createdAt: [current, next].find((o) => o?.status === "wartet")!.createdAt })
                          ? hasPm
                            ? "Wir buchen gleich ab, dann startet die Lieferung."
                            : "Bitte hinterlegen Sie oben eine Zahlungsart, dann buchen wir ab und die Lieferung startet."
                          : hasPm
                            ? "Wir prüfen kurz Ihre Registernummer, dann buchen wir ab und die Lieferung startet."
                            : "Bitte hinterlegen Sie oben eine Zahlungsart. Danach prüfen wir kurz Ihre Registernummer und die Lieferung startet."}
                      </p>
                    ) : next && ["paid", "processing"].includes(next.status) ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="font-medium">Nächste Woche ({fmtWeek(nextWeek.start)})</div>
                          <div className="text-[color:var(--muted)]">
                            {next.quantity} Leads bestellt · {brutto(Number(next.amount), isSteuer(next.steuer) ? next.steuer : "steuerpflichtig")} · {STATUS[next.status]?.label}
                          </div>
                        </div>
                        <form action={toggleAutoRenewAction}>
                          <input type="hidden" name="orderId" value={next.id} />
                          <button className="inline-flex min-h-10 items-center text-sm font-medium text-[color:var(--brand)] hover:underline">
                            {next.autoRenew ? "Automatische Verlängerung beenden" : "Jede Woche wiederholen"}
                          </button>
                        </form>
                      </div>
                    ) : (
                      <OrderForm
                        subscriptionId={s.id}
                        price={price}
                        steuer={steuer}
                        credit={credits.amount}
                        min={MIN_ORDER}
                        defaultQty={current?.quantity ?? next?.quantity ?? 20}
                        canOrderThisWeek={!current || !["paid", "processing"].includes(current.status)}
                        weekLabels={{ this: fmtWeek(thisWeek.start), next: fmtWeek(nextWeek.start) }}
                        disabled={!hasPm || ctx.preview}
                        tagesLimit={s.stornoErsatz && s.tagesLimit ? s.tagesLimit : null}
                      />
                    )}
                    {current?.autoRenew && !next && ["paid", "processing"].includes(current.status) ? (
                      <p className="mt-3 text-xs text-[color:var(--muted)]">
                        Wird am Freitag automatisch mit {current.quantity} Leads für nächste Woche verlängert, wenn Sie nichts ändern.
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </Card>
          );
        })}
        {subs.length && !subs.every((s) => s.delivery === "pipedrive") ? (
          <p className="text-xs text-[color:var(--muted)]">
            {subs.every((s) => s.stornoErsatz)
              ? istHauptkunde && !own.length
                ? "Reklamationen meldet Ihr Partner innerhalb der Frist im Lead. Für jede anerkannte Reklamation liefern wir kostenlos einen Ersatzlead nach."
                : "Reklamation: innerhalb der vereinbarten Frist im Lead unter „Mehr“ → „Stornieren“ mit Grund. Für jede anerkannte Reklamation liefern wir kostenlos einen Ersatzlead nach."
              : istHauptkunde && !own.length
                ? "Stornos meldet Ihr Partner innerhalb der Frist im Lead. Die Gutschrift wird mit Ihrer nächsten Bestellung verrechnet."
                : "Storno: innerhalb der vereinbarten Frist im Lead unter „Mehr“ → „Stornieren“ mit Grund. Stornierte Leads werden ersatzlos gutgeschrieben."}
          </p>
        ) : null}
      </div>
    </main>
  );
}
