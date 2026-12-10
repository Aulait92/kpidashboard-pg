import { Card, CardHeader } from "@/components/ui";
import { getAppUrl } from "@/lib/email";
import { laufBestellung, laufToken, nichtZugestellt } from "@/lib/ppl/lauf-export";
import { prisma } from "@/lib/prisma";
import { laufNachsendenAction } from "../../actions";

// Lauf als Tabelle (Google Sheet per IMPORTDATA) und Nachsenden nicht zugestellter Leads (Ole, 10.12.2026, Fall Rutsch).
export async function LaufTabelle({ subId, delivery }: { subId: string; delivery: string }) {
  const order = await laufBestellung(subId);
  if (!order) return null;
  const [geliefert, offen] = await Promise.all([prisma.lead.count({ where: { orderId: order.id, isTest: false } }), nichtZugestellt(subId)]);
  let url: string | null = null;
  try {
    url = `${getAppUrl()}/api/ppl/lauf/${laufToken(subId)}`;
  } catch {
    url = null;
  }
  const datum = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit" }).format(order.periodStart);
  return (
    <Card data-lauf-tabelle>
      <CardHeader title="Lauf als Tabelle" hint={`Bestellung ab ${datum}: ${geliefert} von ${order.quantity} Leads geliefert`} />
      <div className="space-y-3 px-5 pb-5 text-sm">
        {url ? (
          <div>
            <div className="text-xs text-[color:var(--muted)]">Im Google Sheet in Zelle A1 einfügen (aktualisiert sich selbst):</div>
            <code className="mt-1 block break-all rounded-[var(--radius-sm)] bg-[color:var(--surface-2,#f3f4f6)] px-2 py-1.5 text-xs">{`=IMPORTDATA("${url}")`}</code>
          </div>
        ) : (
          <p className="text-xs text-[color:var(--muted)]">Tabellen-Link nicht verfügbar (Schlüssel fehlt).</p>
        )}
        {offen.length ? (
          delivery === "pipedrive" ? (
            <p className="text-xs text-[color:var(--muted)]">{offen.length} Leads nicht in Pipedrive angekommen. Zum Nachsenden per E-Mail erst den Lieferweg auf E-Mail umstellen.</p>
          ) : (
            <form action={laufNachsendenAction}>
              <input type="hidden" name="subscriptionId" value={subId} />
              <button type="submit" className="inline-flex h-9 items-center rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 text-sm font-medium hover:bg-[color:var(--surface-2,#f3f4f6)]">
                {offen.length} nicht zugestellte Leads jetzt per E-Mail nachsenden
              </button>
            </form>
          )
        ) : null}
      </div>
    </Card>
  );
}
