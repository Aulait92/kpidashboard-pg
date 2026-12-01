import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Megaphone } from "lucide-react";
import { ButtonLink, Card, CardHeader, EmptyState } from "@/components/ui";
import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { Seite } from "@/components/admin-neu/ui/seite";
import { kurzName } from "@/components/admin-neu/kunden/akte";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/vertrieb/auth";
import { graphApi } from "@/lib/kampagnen/builder";
import { kampagneLaden, kampagnenLaden, type KampagneKurz } from "@/lib/kampagnen/anzeige-hinzufuegen-server";
import { AngelegteListe, AnzeigeHinzufuegenForm, type Angelegt } from "./anzeige-client";

export const metadata = { title: "Anzeige hinzufügen | performancegrowth Admin" };

// Kundenakte › Leads › Anzeige hinzufügen (Ole, 01.12.2026). Wer: Ole bzw. Admin. Situation: eine Kampagne läuft, es
// sollen weitere Texte und Bilder dazu. Aufgabe: neue Anzeigen „wie Anzeige X“ in die bestehende Anzeigengruppe, ohne
// den Werbeanzeigenmanager. Eine Hauptaktion (Anzeigen pausiert anlegen); Vorschau und Aktivieren je Anzeige darunter.

const STATUS: Record<string, string> = { ACTIVE: "läuft", PAUSED: "pausiert", CAMPAIGN_PAUSED: "pausiert", IN_PROCESS: "in Prüfung", WITH_ISSUES: "mit Problemen" };

export default async function AnzeigeHinzufuegen({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kampagne?: string }> }) {
  await connection();
  await requireAuth();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const c = await prisma.customer.findUnique({ where: { id }, select: { name: true, metaAdAccountId: true } });
  if (!c) notFound();
  const konto = (c.metaAdAccountId ?? "").trim().replace(/^act_/, "");
  const zurueck = { href: `/admin/neu/kunden/${id}/leads`, label: kurzName(c.name) };

  if (!/^\d+$/.test(konto)) {
    return (
      <Seite titel="Anzeige hinzufügen" zurueck={zurueck}>
        <Card>
          <EmptyState
            icon={Megaphone}
            title="Kein Meta-Werbekonto hinterlegt."
            text="Tragen Sie das Werbekonto unter Werbekonto & Formulare ein."
            action={
              <ButtonLink href={`/admin/neu/kunden/${id}/leads`} variant="secondary">
                Zu Werbekonto & Formulare
              </ButtonLink>
            }
          />
        </Card>
      </Seite>
    );
  }

  let kampagnen: KampagneKurz[] = [];
  let fehler: string | null = null;
  let detail: Awaited<ReturnType<typeof kampagneLaden>> | null = null;
  try {
    kampagnen = await kampagnenLaden(graphApi, konto);
    const gewaehlt = (sp.kampagne ?? "").replace(/\D/g, "") || kampagnen[0]?.id;
    if (gewaehlt) {
      detail = await kampagneLaden(graphApi, konto, gewaehlt);
      if (!kampagnen.some((k) => k.id === detail!.kampagne.id)) kampagnen = [detail.kampagne, ...kampagnen];
    }
  } catch (e) {
    fehler = e instanceof Error ? e.message : String(e);
  }

  const angelegt = await ladeAngelegte(id);

  return (
    <Seite titel="Anzeige hinzufügen" untertitel="Neue Anzeigen werden pausiert angelegt." zurueck={zurueck}>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-5">
          {fehler ? (
            <Card tone="attention">
              <p className="px-5 py-4 text-sm">Meta nicht erreichbar: {fehler}</p>
            </Card>
          ) : null}
          {kampagnen.length > 1 ? (
            <form method="get" className="block text-sm">
              <label className="block">
                <span className="font-medium">Kampagne</span>
                <AutoSubmitSelect name="kampagne" defaultValue={detail?.kampagne.id} className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 text-sm">
                  {kampagnen.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name} ({STATUS[k.status] ?? k.status.toLowerCase()})
                    </option>
                  ))}
                </AutoSubmitSelect>
              </label>
            </form>
          ) : null}
          {detail && detail.vorlagen.length ? (
            <AnzeigeHinzufuegenForm key={detail.kampagne.id} customerId={id} campaignId={detail.kampagne.id} kampagnenName={detail.kampagne.name} gruppen={detail.gruppen} vorlagen={detail.vorlagen} bilder={detail.bilder} />
          ) : !fehler ? (
            <Card>
              <EmptyState
                icon={Megaphone}
                title={kampagnen.length ? "Keine Anzeige als Vorlage gefunden." : "Noch keine Kampagne im Werbekonto."}
                text="Neue Anzeigen übernehmen Formular und Link einer bestehenden Bildanzeige."
                action={
                  <ButtonLink href={`/admin/neu/kunden/${id}/kampagne`} variant="secondary">
                    Kampagne mit KI erstellen
                  </ButtonLink>
                }
              />
            </Card>
          ) : null}
        </div>
        <div className="min-w-0">
          <Card>
            <CardHeader title="Angelegt" count={angelegt.length} hint="Erst prüfen, dann einzeln aktivieren." />
            <AngelegteListe customerId={id} eintraege={angelegt} />
          </Card>
        </div>
      </div>
    </Seite>
  );
}

/** Hier angelegte Anzeigen (Änderungsprotokoll), neueste zuerst, mit Stand „aktiviert“. */
async function ladeAngelegte(customerId: string): Promise<Angelegt[]> {
  const [neu, aktiv] = await Promise.all([
    prisma.auditLog.findMany({ where: { customerId, action: "meta.anzeige_hinzugefuegt" }, orderBy: { at: "desc" }, take: 40, select: { entityId: true, at: true, details: true } }),
    prisma.auditLog.findMany({ where: { customerId, action: "meta.anzeige_aktiviert" }, select: { entityId: true } }),
  ]);
  const aktiviert = new Set(aktiv.map((a) => a.entityId));
  return neu
    .filter((n) => n.entityId)
    .map((n) => {
      const d = (n.details ?? {}) as { name?: string; vorschau?: string | null; manager?: string };
      return { adId: n.entityId!, name: d.name ?? n.entityId!, vorschau: d.vorschau ?? null, manager: d.manager ?? null, aktiviert: aktiviert.has(n.entityId), am: n.at.toISOString() };
    });
}
