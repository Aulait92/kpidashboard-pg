"use client";

import { terminArtKurz } from "@/lib/termin-art";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { mitZurueck } from "@/lib/kontakt-zurueck";
import { Ban, Phone } from "lucide-react";
import { ButtonLink } from "@/components/ui";
import {
  StornoDialog,
  type StornogrundOption,
} from "@/components/storno-dialog";
import { formatDate, formatEUR } from "@/lib/format";
import { displayProduct, statusToneClass } from "@/lib/products";
import { cn } from "@/lib/utils";
import { berlinTodayIso } from "@/lib/offer-pricing";
import { NextStepButton } from "@/components/next-step";
import { KeinWhatsAppBadge } from "@/components/kein-whatsapp-badge";
import { TestLeadBadge } from "@/components/test-lead-badge";
import { eingangKurz, frischUnberuehrt } from "@/lib/kontakt-liste";
import { isLostStatus } from "@/lib/lead-lost";
import { PplRueckmeldung, sichtbareRueckmeldung } from "@/components/ppl-rueckmeldung";

export type { StornogrundOption };

export type BuyerLeadRow = {
  id: string;
  createdAt: Date;
  name: string | null;
  source: string | null;
  status: string | null;
  reached: boolean;
  closedAt: Date | null;
  revenue: number;
  stornoOptions: StornogrundOption[];
  /** Nur bei Kunden mit WhatsApp-Assistent: nächster gebuchter Termin. */
  appointment?: { startsAt: Date; mode: string } | null;
  /** Nur bei Kunden mit WhatsApp-Assistent: Lead sollte angerufen werden. */
  callback?: boolean;
  /** Wiedervorlage (ISO), falls gesetzt. */
  followUpAt?: string | null;
  /** Offen, aber kein nächster Schritt (lib/lead-next-step.ts). */
  noNextStep?: boolean;
  /** Termin vorbei, Ergebnis fehlt (statt „Kein nächster Schritt“) und der Termin dazu. */
  resultMissing?: boolean;
  pastAppointmentId?: string | null;
  /** Nummer (für das Kennzeichen „Kein WhatsApp“, Klick ruft an). */
  phone?: string | null;
  /** Nicht per WhatsApp erreichbar, frühe Phase (lib/kein-whatsapp-kennzeichen.ts). */
  noWhatsApp?: boolean;
  /** „Falsche Nummer“ gewählt: Zeile rot, Hinweis „Falsche Nr.“ (Ole/Lisa, 15.12.2026) */
  falscheNummer?: boolean;
  /** Testlead (lib/testlead.ts): Abzeichen „Test“. */
  isTest?: boolean;
  /** Lead hat im Chat geschrieben und wartet auf eine Antwort. */
  waiting?: boolean;
  /** Assistent ist im Gespräch (zählt als nächster Schritt). */
  botActive?: boolean;
  /** Pay-per-Lead (offen): Rückmeldung mit einem Tipp (Erreicht, Nicht erreicht, Termin vereinbart). */
  ppl?: boolean;
};

function formatAppt(d: Date): string {
  return new Intl.DateTimeFormat("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Berlin",
  }).format(d);
}

function followUpText(iso: string): string {
  return `Wiedervorlage ${new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit" }).format(new Date(iso))}${followUpOverdue(iso) ? " · überfällig" : ""}`;
}

/** Wiedervorlage vor heute (Berlin): rot wie auf „Heute“ (UX Runde 4). */
function followUpOverdue(iso: string): boolean {
  return berlinTodayIso(new Date(iso)) < berlinTodayIso();
}

function statusText(
  l: BuyerLeadRow,
  labels: Record<string, string>,
  cancelled: boolean,
): string {
  if (cancelled) return "Storno";
  if (l.closedAt != null) return "Abschluss";
  if (!l.status) return "Neuer Lead";
  return labels[l.status] ?? l.status;
}

/** Text und Farbe des nächsten Schritts; null = Knopf „Nächsten Schritt festlegen“ bzw. nichts. */
function naechsterSchritt(l: BuyerLeadRow, termin: (d: Date) => string): { text: string; cls: string } | null {
  if (l.waiting) return { text: "Antwort wartet", cls: "font-semibold text-rose-600" };
  if (l.appointment) return { text: `Termin ${termin(new Date(l.appointment.startsAt))} · ${terminArtKurz(l.appointment.mode)}`, cls: "font-medium text-blue-700" };
  if (l.followUpAt) return { text: followUpText(l.followUpAt), cls: cn("font-medium", followUpOverdue(l.followUpAt) ? "text-rose-600" : "text-violet-700") };
  if (l.callback && !l.noWhatsApp) return { text: "Rückruf nötig", cls: "font-medium text-amber-700" };
  // Verloren oder abgeschlossen (Ole, 08.12.2026): kein „Assistent schreibt“ bzw. „Noch kein Kontakt“ mehr
  if (isLostStatus(l.status) || l.closedAt != null) return null;
  if (l.botActive && !l.noNextStep) return { text: "Assistent schreibt", cls: "text-[color:var(--muted)]" };
  // Frisch und noch unberührt: sichtbar machen statt leerer Zelle (Reaktionszeit)
  if (!l.noNextStep && frischUnberuehrt(l)) return { text: "Noch kein Kontakt", cls: "font-semibold text-amber-700" };
  return null;
}

/** Eingang: „vor 4 Min.“ in Orange (Rot nur für „Antwort wartet“ und „überfällig“, UX-Entwurf 19.12.2026), solange ein frischer Lead noch unberührt ist und der Assistent nicht schreibt (Reaktionszeit). */
function Eingang({ l }: { l: BuyerLeadRow }) {
  const frisch = frischUnberuehrt(l) && !l.botActive;
  return (
    <span suppressHydrationWarning className={cn("tabular-nums", frisch && "font-semibold text-amber-700")} data-eingang={frisch ? "frisch" : undefined}>
      {eingangKurz(new Date(l.createdAt))}
    </span>
  );
}

function isCancelled(status: string | null): boolean {
  return !!status && status.toLowerCase().startsWith("storno");
}

export function BuyerLeadsTable({
  leads,
  showLeadCost = true,
  statusLabels = {},
  title = "Alle Kontakte",
  detailBase = "/buyer/leads/",
  detailSuffix = "?from=leads",
  empty,
}: {
  /** Leerer Zustand mit nächster Handlung (z. B. „Alle Zeiträume anzeigen“); sonst der Standardsatz. */
  empty?: React.ReactNode;
  /** Ziel beim Klick auf einen Lead: `${detailBase}${id}${detailSuffix}`. */
  detailBase?: string;
  detailSuffix?: string;
  leads: BuyerLeadRow[];
  title?: string;
  /** Anzeige-Namen je Status (WhatsApp-Kunden: „In Beratung" → „Termin vereinbart"). */
  statusLabels?: Record<string, string>;
  /** Retainer-Kunden haben keinen Preis pro Lead → Spalte ausblenden. */
  showLeadCost?: boolean;
}) {
  const router = useRouter();
  const listenParameter = useSearchParams();
  const [openStorno, setOpenStorno] = useState<BuyerLeadRow | null>(null);
  const singleProduct = new Set(leads.map((l) => l.source ?? "")).size <= 1;
  // Spalte „Lead-Kosten“ nur mit echten Kosten (UX-Runde 19.11.2026: sonst überall 0,00 €)
  const costColumn = showLeadCost && leads.some((l) => l.revenue > 0);

  if (leads.length === 0) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-6 text-sm text-[color:var(--muted)] shadow-[var(--shadow-md)]">
        {empty ?? "In diesem Zeitraum sind keine Kontakte eingegangen."}
      </div>
    );
  }

  return (
    <>
      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white shadow-[var(--shadow-md)]">
        <div className="flex items-baseline justify-between gap-3 border-b border-[color:var(--border)] px-5 py-3.5">
          <h2 className="text-base font-semibold tracking-tight">
            {title} <span className="font-normal text-[color:var(--muted)]">· {leads.length}</span>
          </h2>
        </div>

        {/* Handy: Karten statt Tabelle */}
        <ul className="divide-y divide-[color:var(--border)] md:hidden">
          {leads.map((l) => {
            const cancelled = isCancelled(l.status);
            const label = statusText(l, statusLabels, cancelled);
            const schritt = naechsterSchritt(l, formatAppt);
            // Pay-per-Lead in früher Phase: Rückmeldung statt „Nächsten Schritt festlegen“ (eine Aktion je Zeile)
            const rueckmeldung = !!l.ppl && !cancelled && !!sichtbareRueckmeldung(l.status);
            // Anruf dran: Rückruf nötig, Wiedervorlage bis heute oder frisch und unberührt; nicht bei „Antwort wartet“ und Ergebnis fehlt
            const anrufen =
              !!l.phone && !cancelled && !l.closedAt && !l.waiting && !l.resultMissing && !l.falscheNummer && !l.noWhatsApp &&
              (!!l.callback || (!!l.followUpAt && berlinTodayIso(new Date(l.followUpAt)) <= berlinTodayIso()) || frischUnberuehrt(l));
            return (
              <li key={l.id} data-falsche-nummer={l.falscheNummer ? "" : undefined}>
                <button
                  type="button"
                  onClick={() => router.push(mitZurueck(`${detailBase}${l.id}${detailSuffix}`, listenParameter))}
                  className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left active:bg-[color:var(--background)]"
                >
                  <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-medium">{l.name ?? "Ohne Namen"}</span>
                      {l.isTest ? <TestLeadBadge /> : null}
                      {l.falscheNummer ? <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">Falsche Nr.</span> : null}
                    </div>
                    <div className="mt-0.5 text-[13px] text-[color:var(--muted)]">
                      <Eingang l={l} />
                      {singleProduct ? "" : ` · ${displayProduct(l.source)}`}
                    </div>
                    {schritt ? <div className={cn("mt-1 text-[13px]", schritt.cls)}>{schritt.text}</div> : null}
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", statusToneClass(cancelled ? "Storno" : l.status))}>
                    {label}
                  </span>
                </button>
                {(l.noNextStep && !schritt) || (l.noWhatsApp && l.phone) || rueckmeldung || anrufen ? (
                  <div className="-mt-1 flex flex-wrap items-center gap-2 px-4 pb-3">
                    {rueckmeldung ? <PplRueckmeldung leadId={l.id} name={l.name ?? "Lead"} status={l.status} /> : null}
                    {/* Eine Handlung je Zeile passend zum nächsten Schritt (UX-Entwurf 19.12.2026): Anrufen, wenn ein Anruf dran ist */}
                    {anrufen && !rueckmeldung ? (
                      <ButtonLink href={`tel:+${l.phone}`} icon={Phone}>
                        Anrufen
                      </ButtonLink>
                    ) : null}
                    {l.noWhatsApp && l.phone ? <KeinWhatsAppBadge phone={l.phone} /> : null}
                    {l.noNextStep && !schritt && !rueckmeldung ? (
                      <NextStepButton leadId={l.id} name={l.name ?? "Lead"} source={l.source} resultMissing={!!l.resultMissing} appointmentId={l.pastAppointmentId ?? null} label={l.resultMissing ? "Ergebnis eintragen" : "Nächsten Schritt festlegen"} />
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-sm">
            <thead className="bg-[color:var(--brand-soft)]/30 text-xs font-semibold uppercase tracking-wide text-[color:var(--muted)]">
              <tr>
                <th className="px-3 py-2.5 text-left">Eingang</th>
                <th className="px-3 py-2.5 text-left">Name</th>
                {singleProduct ? null : <th className="px-3 py-2.5 text-left">Produkt</th>}
                <th className="px-3 py-2.5 text-left">Phase</th>
                <th className="px-3 py-2.5 text-left">Nächster Schritt</th>
                {costColumn ? (
                  <th className="px-3 py-2.5 text-right">Lead-Kosten</th>
                ) : null}
                <th className="px-3 py-2.5 text-right"></th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => {
                const closed = l.closedAt != null;
                const cancelled = isCancelled(l.status);
                const href = mitZurueck(`${detailBase}${l.id}${detailSuffix}`, listenParameter);
                return (
                  <tr
                    key={l.id}
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest("button, form, a, input")) return;
                      router.push(href);
                    }}
                    className={cn(
                      "cursor-pointer border-b border-[color:var(--border)] transition last:border-b-0",
                      "hover:bg-[color:var(--brand-soft)]/40",
                    )}
                    data-falsche-nummer={l.falscheNummer ? "" : undefined}
                  >
                    <td className="whitespace-nowrap px-3 py-2.5 text-[color:var(--foreground)]" title={formatDate(l.createdAt)}>
                      <Eingang l={l} />
                    </td>
                    <td className="px-3 py-2.5 font-medium text-[color:var(--foreground)]">
                      {/* Name als Link: mit Tab erreichbar und in neuem Tab zu öffnen (UX-Entwurf 19.12.2026) */}
                      <Link href={href} className="rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)]">
                        {l.name ?? <span className="text-[color:var(--muted)]">Ohne Namen</span>}
                      </Link>
                      {l.isTest ? <TestLeadBadge className="ml-2 align-middle" /> : null}
                      {l.noWhatsApp && l.phone ? <KeinWhatsAppBadge phone={l.phone} className="ml-2 align-middle" /> : null}
                      {l.falscheNummer ? (
                        <span className="ml-2 inline-flex rounded-full bg-amber-50 px-2 py-0.5 align-middle text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">Falsche Nr.</span>
                      ) : null}
                    </td>
                    {singleProduct ? null : (
                      <td className="px-3 py-2.5 text-[color:var(--foreground)]">
                        {displayProduct(l.source)}
                      </td>
                    )}
                    <td className="px-3 py-2.5">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                            statusToneClass(cancelled ? "Storno" : closed ? "Abschluss" : l.status),
                          )}
                        >
                          {statusText(l, statusLabels, cancelled)}
                        </span>
                    </td>
                    <td className="px-3 py-2.5">
                      {(() => {
                        const schritt = naechsterSchritt(l, (d) => `${formatAppt(d)} Uhr`);
                        const rueckmeldung = !!l.ppl && !cancelled && !!sichtbareRueckmeldung(l.status);
                        return rueckmeldung ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <PplRueckmeldung leadId={l.id} name={l.name ?? "Lead"} status={l.status} />
                            {schritt ? <span className={cn("text-[13px]", schritt.cls)}>{schritt.text}</span> : null}
                          </div>
                        ) : schritt ? (
                          <span className={cn("text-[13px]", schritt.cls)}>{schritt.text}</span>
                        ) : l.noNextStep ? (
                          <NextStepButton leadId={l.id} name={l.name ?? "Lead"} source={l.source} resultMissing={!!l.resultMissing} appointmentId={l.pastAppointmentId ?? null} label={l.resultMissing ? "Ergebnis eintragen" : "Nächsten Schritt festlegen"} />
                        ) : null;
                      })()}
                    </td>
                    {costColumn ? (
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatEUR(l.revenue)}
                      </td>
                    ) : null}
                    <td className="px-3 py-2.5 text-right">
                      {cancelled ? (
                        <span className="text-xs text-[color:var(--muted)]">
                          storniert
                        </span>
                      ) : l.stornoOptions.length === 0 ? null : (
                        <button
                          type="button"
                          onClick={() => setOpenStorno(l)}
                          className="inline-flex items-center gap-1 rounded-md border border-[color:var(--border)] px-2 py-1 text-xs font-medium text-rose-700 transition hover:border-rose-300 hover:bg-rose-50"
                        >
                          <Ban className="h-3 w-3" />
                          Stornieren
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {openStorno ? (
        <StornoDialog
          leadId={openStorno.id}
          leadName={openStorno.name}
          leadCreatedAt={openStorno.createdAt}
          stornoOptions={openStorno.stornoOptions}
          onClose={() => setOpenStorno(null)}
        />
      ) : null}
    </>
  );
}
