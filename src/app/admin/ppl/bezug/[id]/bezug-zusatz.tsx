import { Card, CardHeader } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import { parseAddresses } from "@/lib/ppl/lead-mail";
import { fmtWeek, weekRange } from "@/lib/ppl/periods";
import { areaQuotas } from "@/lib/ppl/engine";
import { deleteAreaAction, manualOrderAction, moveOrderAction, retryOrderAction, saveAreaAction, splitOrderAction, ueberweisungEingegangenAction } from "../../actions";
import { TestLeadButton } from "./test-lead-button";
import { SteuerKarte } from "./steuer-karte";
import { PipedriveStatus } from "./pipedrive-status";
import { LaufTabelle } from "./lauf-tabelle";
import { PerRechnungKnopf } from "./per-rechnung-knopf";
import { perRechnungMoeglich } from "@/lib/ppl/erste-woche-rechnung";
import { bestellBetrag, effektiveSteuer } from "@/lib/ppl/steuer";
import { parseZahlungsziel } from "@/lib/mahnwesen";

// Lieferung testen, Gebiete mit Vorrang und Bestellungen eines Bezugs: gemeinsam für /admin/ppl/bezug/[id] und
// den neuen Admin (/admin/neu/leads/ppl/bezug/[id]).

type Bezug = NonNullable<Awaited<ReturnType<typeof prisma.leadSubscription.findUnique<{ where: { id: string }; include: { orders: true; areas: true } }>>>>;

export async function BezugZusatz({ sub }: { sub: Bezug | null }) {
  const quotas = sub ? new Map((await areaQuotas(sub)).map((q) => [q.id, q])) : new Map();
  const testTargets = !sub
    ? []
    : sub.delivery === "email" || sub.delivery === "app_pdf"
      ? parseAddresses(sub.deliveryEmail)
      : sub.delivery === "webhook" && sub.webhookUrl
        ? [hostOf(sub.webhookUrl)]
        : [];
  const lastTest = testTargets.length
    ? await prisma.auditLog.findFirst({ where: { action: "ppl.test", entityId: sub!.id }, orderBy: { at: "desc" }, select: { at: true, details: true } })
    : null;
  const lastOk = (lastTest?.details as { ok?: boolean } | null)?.ok;
  const field = "mt-1 block h-9 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-2 text-sm text-[color:var(--foreground)]";
  // Wartende Bestellung per Rechnung (lib/ppl/erste-woche-rechnung.ts): Zahler, Registerprüfung und Zahlungsziel
  const zahlerFelder = { id: true, vermittlerRegisterNr: true, vermittlerRegisterStatus: true, vermittlerGeprueftAt: true, bankTransferDays: true } as const;
  const konto = sub?.orders.some((o) => o.status === "wartet")
    ? await prisma.customer.findUnique({ where: { id: sub.customerId }, select: { ...zahlerFelder, bestelltUeber: { select: zahlerFelder } } })
    : null;
  const zahler = konto?.bestelltUeber ?? konto;
  const eurFmt = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
  const thisWeek = weekRange().start;
  const nextWeek = weekRange(new Date(), 1).start;
  return (
    <>
        {sub ? <SteuerKarte sub={sub} /> : null}
        {sub?.delivery === "pipedrive" ? <PipedriveStatus customerId={sub.customerId} /> : null}
        {sub && sub.period === "week" ? <LaufTabelle subId={sub.id} delivery={sub.delivery} /> : null}
        {sub && testTargets.length ? (
          <TestLeadButton
            subscriptionId={sub.id}
            targets={testTargets}
            pdfOnly={sub.delivery === "app_pdf"}
            last={lastTest ? `${lastTest.at.toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" })}${lastOk === false ? ", mit Fehler" : ""}` : null}
          />
        ) : null}
        {sub ? (
          <Card>
            <CardHeader title="Gebiete mit Vorrang" />
            <p className="px-5 pb-1 text-sm text-[color:var(--muted)]">
              Leads aus diesen PLZ gehen zuerst hierher, bis die Menge erreicht ist; ohne PLZ-Filter nur Leads aus den Gebieten.
            </p>
            <ul className="divide-y divide-[color:var(--border)] text-sm">
              {sub.areas.map((a) => {
                const q = quotas.get(a.id);
                return (
                  <li key={a.id} className="px-5 py-3">
                    <form action={saveAreaAction} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="subscriptionId" value={sub.id} />
                      <input type="hidden" name="id" value={a.id} />
                      <label className="text-xs text-[color:var(--muted)]">
                        Name
                        <input name="label" defaultValue={a.label ?? ""} className={`${field} w-32`} />
                      </label>
                      <label className="min-w-0 flex-1 text-xs text-[color:var(--muted)]">
                        PLZ-Bereiche
                        <input name="plzRanges" defaultValue={a.plzRanges} className={`${field} w-full`} />
                      </label>
                      <label className="text-xs text-[color:var(--muted)]">
                        Menge
                        <input name="quantity" inputMode="numeric" defaultValue={a.quantity} className={`${field} w-20`} />
                      </label>
                      <label className="text-xs text-[color:var(--muted)]">
                        je
                        <select name="period" defaultValue={a.period ?? ""} className={field}>
                          <option value="">wie Bezug</option>
                          <option value="week">Woche</option>
                          <option value="month">Monat</option>
                        </select>
                      </label>
                      <button className="h-9 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 font-medium">Speichern</button>
                    </form>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-[color:var(--muted)]">
                      <span className="tabular-nums">Im Zeitraum: {q?.delivered ?? 0} von {a.quantity} geliefert{q && q.delivered >= a.quantity ? " · voll, Vorrang pausiert" : ""}</span>
                      <form action={deleteAreaAction}>
                        <input type="hidden" name="id" value={a.id} />
                        <button className="text-rose-600 hover:underline">Gebiet löschen</button>
                      </form>
                    </div>
                  </li>
                );
              })}
            </ul>
            <form action={saveAreaAction} className="flex flex-wrap items-end gap-2 border-t border-[color:var(--border)] px-5 py-4 text-sm">
              <input type="hidden" name="subscriptionId" value={sub.id} />
              <label className="text-xs text-[color:var(--muted)]">
                Name
                <input name="label" placeholder="z. B. Hamburg" className={`${field} w-32`} />
              </label>
              <label className="min-w-0 flex-1 text-xs text-[color:var(--muted)]">
                PLZ-Bereiche
                <input name="plzRanges" placeholder="20000-22999|25400" required className={`${field} w-full`} />
              </label>
              <label className="text-xs text-[color:var(--muted)]">
                Menge
                <input name="quantity" inputMode="numeric" required placeholder="20" className={`${field} w-20`} />
              </label>
              <label className="text-xs text-[color:var(--muted)]">
                je
                <select name="period" defaultValue="" className={field}>
                  <option value="">wie Bezug</option>
                  <option value="week">Woche</option>
                  <option value="month">Monat</option>
                </select>
              </label>
              <button className="h-9 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 font-medium">Gebiet hinzufügen</button>
            </form>
          </Card>
        ) : null}
        {sub?.period === "week" ? (
          <Card>
            <CardHeader title="Bestellungen" />
            <ul className="divide-y divide-[color:var(--border)] text-sm">
              {sub.orders.map((o) => (
                <li key={o.id} className="flex justify-between px-5 py-2.5">
                  <span>{fmtWeek(o.periodStart)}</span>
                  <span className="tabular-nums">
                    {o.quantity} Leads · {Number(o.amount).toLocaleString("de-DE", { style: "currency", currency: "EUR" })} · {o.status}
                    {o.autoRenew ? " · wiederholt" : ""}
                    {o.invoiceNumber && ["failed", "ueberweisung"].includes(o.status) ? ` · ${o.invoiceNumber}` : ""}
                    {["failed", "ueberweisung"].includes(o.status) && o.stripeInvoiceId ? (
                      <form action={ueberweisungEingegangenAction} className="inline">
                        <input type="hidden" name="orderId" value={o.id} />
                        <button className="ml-2 font-medium text-[color:var(--brand)] hover:underline" data-ueberweisung-eingegangen>
                          Überweisung eingegangen
                        </button>
                      </form>
                    ) : null}
                    {o.status === "wartet" && zahler ? (() => {
                      const regel = perRechnungMoeglich({ status: o.status, productKey: sub.productKey, steuer: sub.steuer, zahlerGeprueftAt: zahler.vermittlerGeprueftAt });
                      const b = bestellBetrag({ price: Number(sub.price), quantity: o.quantity, credit: 0, steuer: effektiveSteuer(sub, zahler).steuer });
                      return <PerRechnungKnopf orderId={o.id} sperre={regel.ok ? null : regel.grund} betrag={eurFmt(b.brutto)} tage={parseZahlungsziel(zahler.bankTransferDays)} />;
                    })() : null}
                    {o.status === "failed" && o.periodStart.getTime() >= thisWeek.getTime() ? (
                      <form action={retryOrderAction} className="inline">
                        <input type="hidden" name="orderId" value={o.id} />
                        <button className="ml-2 font-medium text-[color:var(--brand)] hover:underline" data-erneut-abbuchen>
                          Erneut abbuchen
                        </button>
                      </form>
                    ) : null}
                    {["paid", "processing"].includes(o.status) && o.periodStart.getTime() > thisWeek.getTime() ? (
                      <details className="mt-1 text-right" data-bestellung-verschieben>
                        <summary className="cursor-pointer text-xs font-medium text-[color:var(--brand)]">Verschieben</summary>
                        <form action={moveOrderAction} className="mt-1 flex flex-wrap items-end justify-end gap-2 text-xs">
                          <input type="hidden" name="orderId" value={o.id} />
                          <label className="text-[color:var(--muted)]">
                            In die Woche vom
                            <input name="ab" type="date" defaultValue={new Date(thisWeek.getTime() + 12 * 3_600_000).toISOString().slice(0, 10)} className={field} />
                          </label>
                          <button className="h-9 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 font-medium hover:bg-[color:var(--surface-2,#f3f4f6)]">Verschieben</button>
                        </form>
                      </details>
                    ) : null}
                    {["paid", "processing"].includes(o.status) && o.quantity > 1 ? (
                      <details className="mt-1 text-right" data-bestellung-aufteilen>
                        <summary className="cursor-pointer text-xs font-medium text-[color:var(--brand)]">Aufteilen</summary>
                        <form action={splitOrderAction} className="mt-1 flex flex-wrap items-end justify-end gap-2 text-xs">
                          <input type="hidden" name="orderId" value={o.id} />
                          <label className="text-[color:var(--muted)]">
                            Jetzt
                            <input name="jetzt" type="number" min={1} max={o.quantity - 1} defaultValue={Math.ceil(o.quantity / 3)} className={`${field} w-20`} />
                          </label>
                          <label className="text-[color:var(--muted)]">
                            Rest ab Woche vom
                            <input name="ab" type="date" defaultValue={new Date(nextWeek.getTime() + 12 * 3_600_000).toISOString().slice(0, 10)} className={field} />
                          </label>
                          <button className="h-9 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 font-medium hover:bg-[color:var(--surface-2,#f3f4f6)]">Aufteilen</button>
                        </form>
                      </details>
                    ) : null}
                  </span>
                </li>
              ))}
              {!sub.orders.length ? <li className="px-5 py-3 text-[color:var(--muted)]">Noch keine Bestellung.</li> : null}
            </ul>
            <form action={manualOrderAction} className="flex flex-wrap items-end gap-2 border-t border-[color:var(--border)] px-5 py-4 text-sm">
              <input type="hidden" name="subscriptionId" value={sub.id} />
              <label className="text-xs text-[color:var(--muted)]">
                Woche
                <select name="week" className="mt-1 block h-9 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-2 text-sm text-[color:var(--foreground)]">
                  <option value="0">diese ({fmtWeek(thisWeek)})</option>
                  <option value="1">nächste ({fmtWeek(nextWeek)})</option>
                </select>
              </label>
              <label className="text-xs text-[color:var(--muted)]">
                Anzahl
                <input name="quantity" inputMode="numeric" defaultValue={20} className="mt-1 block h-9 w-20 rounded-[var(--radius-sm)] border border-[color:var(--border)] px-2 text-sm text-[color:var(--foreground)]" />
              </label>
              <button className="h-9 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 font-medium">Von Hand bestellen (bezahlt)</button>
              <p className="w-full text-xs text-[color:var(--muted)]">Für Zahlung per Überweisung oder Kulanz: ohne Stripe, gilt sofort als bezahlt.</p>
            </form>
          </Card>
        ) : null}
    </>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
