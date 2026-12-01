import { Badge, Card, CardHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { prisma } from "@/lib/prisma";
import { pipedriveErneutAction, pipedriveTestAdminAction } from "../../actions";
import { PipedriveTokenAdmin } from "./pipedrive-token-admin";

// Admin: Stand der Pipedrive-Lieferung eines Bezugs (lib/ppl/pipedrive.ts). Nie der Token.
const fmt = (d: Date | null) => (d ? d.toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" }) : "noch nie");

export async function PipedriveStatus({ customerId }: { customerId: string }) {
  const [v, stand, letzteFehler] = await Promise.all([
    prisma.pipedriveVerbindung.findUnique({
      where: { customerId },
      select: { domain: true, pipelineName: true, stageNeuName: true, stageNeuId: true, stageReklamationId: true, webhookId: true, status: true, fehler: true, getestetAt: true, abgleichAt: true, verbundenVon: true },
    }),
    prisma.pipedriveLieferung.groupBy({ by: ["status"], where: { customerId }, _count: { _all: true } }),
    prisma.pipedriveLieferung.findMany({ where: { customerId, status: { in: ["fehler", "aufgegeben"] } }, orderBy: { updatedAt: "desc" }, take: 3, select: { leadId: true, fehler: true, versuche: true } }),
  ]);
  const n = (s: string) => stand.find((x) => x.status === s)?._count._all ?? 0;
  const reklamiert = await prisma.pipedriveLieferung.count({ where: { customerId, reklamiertAt: { not: null } } });
  return (
    <Card>
      <CardHeader title="Pipedrive" actions={<Badge tone={!v ? "warning" : v.status === "fehler" ? "danger" : "success"}>{!v ? "nicht verbunden" : v.status === "fehler" ? "Fehler" : "verbunden"}</Badge>} />
      <div className="space-y-2 px-5 pb-5 text-sm" data-pipedrive-status>
        {!v ? (
          <p className="text-[color:var(--muted)]">Bis zur Verbindung bekommt der Bezug keine Leads. Den Token trägt der Kunde unter Leads bestellen ein oder Sie hier.</p>
        ) : (
          <>
            <p>
              {v.domain ? `${v.domain}.pipedrive.com · ` : ""}
              {v.pipelineName ?? "Pipeline fehlt"} › {v.stageNeuName}
              {v.stageReklamationId ? " · Reklamationsstufe da" : " · keine Reklamationsstufe"}
              {v.webhookId ? " · Webhook aktiv" : " · ohne Webhook (nur stündlicher Abgleich)"}
            </p>
            <p className="text-[color:var(--muted)]">
              Geprüft {fmt(v.getestetAt)} · Abgleich {fmt(v.abgleichAt)} · verbunden von {v.verbundenVon ?? "unbekannt"}
            </p>
            {v.fehler ? <p className="text-rose-700">{v.fehler}</p> : null}
          </>
        )}
        <p>
          Zugestellt {n("ok")} · offen {n("offen") + n("laeuft")} · Fehler {n("fehler")} · aufgegeben {n("aufgegeben")} · reklamiert {reklamiert}
        </p>
        {letzteFehler.map((f) => (
          <p key={f.leadId} className="text-xs text-rose-700">
            Lead {f.leadId}: {f.fehler} ({f.versuche} Versuche)
          </p>
        ))}
        {!v ? <PipedriveTokenAdmin customerId={customerId} verbunden={false} /> : null}
        <div className="flex flex-wrap gap-3 pt-1">
          {v ? (
            <form action={pipedriveTestAdminAction}>
              <input type="hidden" name="customerId" value={customerId} />
              <SubmitButton pendingLabel="Prüft …" className="min-h-10 text-sm font-medium text-[color:var(--brand)] hover:underline">
                Verbindung prüfen
              </SubmitButton>
            </form>
          ) : null}
          {n("fehler") + n("aufgegeben") > 0 ? (
            <form action={pipedriveErneutAction}>
              <input type="hidden" name="customerId" value={customerId} />
              <SubmitButton pendingLabel="Sendet …" className="min-h-10 text-sm font-medium text-[color:var(--brand)] hover:underline">
                Fehlgeschlagene erneut senden
              </SubmitButton>
            </form>
          ) : null}
        </div>
        {v ? (
          <details className="pt-1">
            <summary className="inline-flex min-h-10 cursor-pointer items-center text-sm font-medium text-[color:var(--muted)]">Token ändern</summary>
            <PipedriveTokenAdmin customerId={customerId} verbunden />
          </details>
        ) : null}
      </div>
    </Card>
  );
}
