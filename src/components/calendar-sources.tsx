"use client";
import { WebexAnleitung } from "@/components/webex-anleitung";

// Verfügbarkeit einstellen: Quelle wählen (Google/Microsoft, ICS-Link,
// Allianz-Online-Kalender), Lead-Zeiten und „Zeit blockieren".
// Die Server-Actions kommen als Props (Kundenbereich bzw. Admin mit customerId).

import { useActionState, useState, useTransition } from "react";
import { CheckCircle2, ChevronDown, Clock, Copy, Forward, Loader2, Mail, Plus, Trash2, X } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { TimeSelect } from "@/components/time-select";
import { CopyField } from "@/components/termin/copy-field";
import type { SourceResult } from "@/lib/calendar/sources";
import { videoLinkHinweis, type VideoWeg } from "@/lib/video-raum";
import { aktiveTage, aufTageVerteilen, gemeinsameZeiten } from "@/lib/calendar/zeiten-gleich";

type FormAction = (prev: SourceResult, fd: FormData) => Promise<SourceResult>;
type PlainAction = (fd: FormData) => Promise<void>;

const input =
  "h-11 w-full rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 text-base sm:text-[15px] outline-none focus:border-[color:var(--brand)] focus:ring-2 focus:ring-[color:var(--brand)]/20";
const chip =
  "block min-w-[3.25rem] rounded-full border border-[color:var(--border)] bg-white px-3 py-1.5 text-center text-sm transition peer-checked:border-[color:var(--brand)] peer-checked:bg-[#EFF6FF] peer-checked:font-semibold peer-checked:text-[color:var(--brand)] peer-focus-visible:ring-2 peer-focus-visible:ring-[color:var(--brand)]/30";

function Result({ state }: { state: SourceResult }) {
  if (state.error) return <p role="alert" className="text-sm font-medium text-rose-700">{state.error}</p>;
  if (state.ok)
    return (
      <p className="flex items-start gap-1.5 text-sm font-medium text-emerald-700">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {state.info ?? "Gespeichert."}
      </p>
    );
  return null;
}

function Submit({ pending, disabled, children, variant = "primary" }: { pending: boolean; disabled?: boolean; children: React.ReactNode; variant?: "primary" | "secondary" }) {
  return (
    <button type="submit" disabled={pending || disabled} className={buttonClass(variant, "md")}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

// ─── Lead-Zeiten ────────────────────────────────────────────────────────

const DAYS: Array<[number, string]> = [
  [1, "Mo"],
  [2, "Di"],
  [3, "Mi"],
  [4, "Do"],
  [5, "Fr"],
  [6, "Sa"],
  [0, "So"],
];
const DURATIONS = [15, 30, 45, 60] as const;
const STEPS = [15, 30, 45, 60] as const;
const DEFAULT_STEP = 60;

type Range = [string, string];
type Days = Record<number, Range[]>;
export type LeadTimesInitial = {
  weekdays: number[];
  times: string[];
  durationMin?: number;
  schedule?: { step: number; days: Record<number, Range[]> } | null;
};

const toMin = (s: string) => (s === "24:00" ? 1440 : /^\d{1,2}:\d{2}$/.test(s) ? Number(s.split(":")[0]) * 60 + Number(s.split(":")[1]) : NaN);
const fromMin = (m: number) => (m >= 1440 ? "24:00" : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
const hm = (s: string) => s.replace(/^0/, "");

/** Startzeiten eines Zeitraums (wie lib/calendar/lead-times.ts rangeStarts, hier ohne Server-Import). */
function starts(range: Range, step: number, duration: number): string[] {
  const f = toMin(range[0]);
  const t = toMin(range[1]);
  if (!Number.isFinite(f) || !Number.isFinite(t)) return [];
  const out: string[] = [];
  for (let m = f; m + duration <= t && m < 1440 && out.length < 96; m += step) out.push(fromMin(m));
  return out;
}

/** Einheitliche Zeiten (z. B. 10, 14, 16 Uhr) als Zeiträume je Tag (wie scheduleFromTimes). */
function initialSchedule(initial: LeadTimesInitial): { step: number; days: Days } {
  if (initial.schedule) return { step: initial.schedule.step, days: initial.schedule.days };
  const dur = initial.durationMin ?? 30;
  const mins = [...initial.times].sort().map(toMin);
  const diffs = mins.slice(1).map((m, i) => m - mins[i]);
  const counts = new Map<number, number>();
  diffs.forEach((d) => counts.set(d, (counts.get(d) ?? 0) + 1));
  const common = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const step = common && (STEPS as readonly number[]).includes(common) ? common : DEFAULT_STEP;
  const ranges: Range[] = [];
  for (let i = 0; i < mins.length; ) {
    let j = i;
    while (j + 1 < mins.length && mins[j + 1] - mins[j] === step) j++;
    ranges.push([fromMin(mins[i]), fromMin(Math.min(mins[j] + dur, 1440))]);
    i = j + 1;
  }
  const days: Days = {};
  for (const d of initial.weekdays) days[d] = ranges.map((r) => [r[0], r[1]] as Range);
  return { step, days };
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[color:var(--muted)] sm:h-9 sm:w-9 transition hover:bg-[color:var(--surface-sunken,#f1f5f9)] hover:text-[color:var(--foreground,#0f172a)] disabled:opacity-50"
    >
      {children}
    </button>
  );
}

/**
 * „Wann dürfen Leads Termine buchen?“ – wie bei Calendly: je Wochentag ein oder
 * mehrere Zeiträume (z. B. Montag nur 8–13 Uhr), Startzeiten im gewählten Abstand.
 */
export function LeadTimesForm({
  initial,
  action,
  readOnly,
  hidden,
  source = "none",
  fixedDuration,
  nurBeiAenderung = false,
  zweitrangig = false,
}: {
  /**
   * „Zeiten speichern“ erst bei einer Änderung zeigen, am Handy als feste Leiste über der Navigation (Mein Kalender,
   * UX-Runde Team C, Ole 19.11.2026). Einrichtung und Admin zeigen den Knopf wie bisher immer.
   */
  nurBeiAenderung?: boolean;
  initial: LeadTimesInitial;
  /** Termindauer kommt von woanders (z. B. Termintyp der Vertriebs-Buchungsseite): Auswahl ausblenden */
  fixedDuration?: number;
  action: FormAction;
  readOnly: boolean;
  hidden?: Record<string, string>;
  /**
   * Welche Quelle zeigt uns die belegten Zeiten? Davon hängt ab, wie die
   * Zeiten im Allianz-Kalender freigehalten werden (eine echte Blockierung
   * sähen wir über ICS bzw. den Online-Kalender sonst als belegt).
   */
  source?: "none" | "ics" | "allianz" | "ohne";
  /** Speichern als Nebenaktion (Einrichtung Allianz: Hauptaktion ist dort „Verbinden“) */
  zweitrangig?: boolean;
}) {
  const init = initialSchedule(initial);
  // Gespeicherter Stand (für nurBeiAenderung): Dauer, Takt und Zeiten je Tag in fester Reihenfolge
  const standVon = (dauer: number, takt: number, tage: Days) => JSON.stringify([dauer, takt, DAYS.map(([d]) => tage[d] ?? [])]);
  const [gespeichert, setGespeichert] = useState(() => standVon(fixedDuration ?? initial.durationMin ?? 30, init.step, init.days));
  const [state, formAction, pending] = useActionState<SourceResult, FormData>(async (prev, fd) => {
    const r = await action(prev, fd);
    if (r.ok) setGespeichert(String(fd.get("_stand") ?? ""));
    return r;
  }, {});
  const [, startTransition] = useTransition();
  const [duration, setDuration] = useState<number>(fixedDuration ?? initial.durationMin ?? 30);
  const [step, setStep] = useState<number>(init.step);
  const [days, setDays] = useState<Days>(init.days);
  const [lastRange, setLastRange] = useState<Range>(() => Object.values(init.days)[0]?.[0] ?? ["09:00", "17:00"]);
  // Gleiche Zeiten an allen Tagen (Ole, 16.11.2026): einmal zeigen, Wochentage als Schalter. Nur Anzeige, gespeichert
  // wird derselbe Zeitplan je Tag (lib/calendar/zeiten-gleich.ts). „Tage einzeln einstellen“ öffnet die Ansicht je Tag.
  const [einzeln, setEinzeln] = useState(() => gemeinsameZeiten(init.days) == null);
  const [gemeinsam, setGemeinsam] = useState<Range[]>(() => gemeinsameZeiten(init.days) ?? [["09:00", "17:00"]]);
  const tage = aktiveTage(days);
  const gemeinsamSetzen = (ranges: Range[]) => {
    setGemeinsam(ranges);
    setDays(aufTageVerteilen(ranges, tage));
  };
  const tagUmschalten = (d: number) => setDays(aufTageVerteilen(gemeinsam, tage.includes(d) ? tage.filter((t) => t !== d) : [...tage, d]));
  const gemeinsamStarts = [...new Set(gemeinsam.flatMap((r) => starts(r, step, duration)))].sort();

  const setDay = (d: number, ranges: Range[]) =>
    setDays((prev) => {
      const next = { ...prev };
      if (ranges.length) next[d] = ranges;
      else delete next[d];
      return next;
    });
  const update = (d: number, i: number, which: 0 | 1, v: string) => {
    const ranges = (days[d] ?? []).map((r, k) => (k === i ? ((which === 0 ? [v, r[1]] : [r[0], v]) as Range) : r));
    setDay(d, ranges);
    if (ranges[i]) setLastRange(ranges[i]);
  };
  const add = (d: number) => {
    const ranges = days[d] ?? [];
    if (!ranges.length) return setDay(d, [lastRange]);
    const end = toMin(ranges[ranges.length - 1][1]);
    const f = Math.min(end + 60, 22 * 60);
    setDay(d, [...ranges, [fromMin(f), fromMin(Math.min(f + 120, 23 * 60))]]);
  };
  const copyToAll = (d: number) => {
    const ranges = days[d] ?? [];
    setDays((prev) => {
      const next: Days = {};
      for (const [k] of DAYS) if (prev[k]?.length || k === d) next[k] = ranges.map((r) => [r[0], r[1]] as Range);
      return next;
    });
  };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    // Kein automatisches Zurücksetzen des Formulars nach dem Speichern (sonst springt die Anzeige auf den alten Stand)
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  };

  return (
    <form onSubmit={submit} className="space-y-5" data-lead-times>
      {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
      <input type="hidden" name="duration" value={duration} />
      <input type="hidden" name="schedule" value={JSON.stringify({ step, days })} />
      <input type="hidden" name="_stand" value={standVon(duration, step, days)} />
      <fieldset hidden={fixedDuration != null}>
        <legend className="text-sm font-medium">Termindauer</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {DURATIONS.map((d) => (
            <label key={d} className="cursor-pointer">
              <input type="radio" name="_duration" checked={duration === d} onChange={() => setDuration(d)} className="peer sr-only" />
              <span className={chip}>{d} Min.</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-medium">Termine beginnen alle</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {STEPS.map((st) => (
            <label key={st} className="cursor-pointer">
              <input type="radio" name="_step" checked={step === st} onChange={() => setStep(st)} className="peer sr-only" />
              <span className={chip}>{st} Min.</span>
            </label>
          ))}
        </div>
      </fieldset>
      {!einzeln ? (
      <fieldset data-zeiten-gemeinsam>
        <legend className="text-sm font-medium">An diesen Tagen</legend>
        <div className="mt-2 flex flex-wrap gap-1.5 sm:gap-2">
          {DAYS.map(([d, label]) => (
            <button
              key={d}
              type="button"
              disabled={readOnly}
              aria-pressed={tage.includes(d)}
              onClick={() => tagUmschalten(d)}
              className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold transition ${
                tage.includes(d) ? "bg-[color:var(--brand)] text-white" : "bg-[color:var(--surface-sunken,#f1f5f9)] text-[color:var(--muted)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mt-4 text-sm font-medium">Zu diesen Zeiten</div>
        <div className="mt-2 space-y-2">
          {gemeinsam.map((r, i) => (
            <div key={i} className="flex items-center gap-1.5 sm:flex-wrap">
              <TimeSelect
                value={r[0]}
                onChange={(v) => gemeinsamSetzen(gemeinsam.map((x, k) => (k === i ? ([v, x[1]] as Range) : x)))}
                max="23:45"
                ariaLabel="Von"
                className="w-[6.5rem] sm:w-[7.25rem]"
                disabled={readOnly}
              />
              <span className="hidden text-[color:var(--muted)] sm:inline">bis</span>
              <TimeSelect
                value={r[1]}
                onChange={(v) => gemeinsamSetzen(gemeinsam.map((x, k) => (k === i ? ([x[0], v] as Range) : x)))}
                min={fromMin(Math.min(toMin(r[0]) + 15, 1440))}
                max="24:00"
                ariaLabel="Bis"
                className="w-[6.5rem] sm:w-[7.25rem]"
                disabled={readOnly}
              />
              {gemeinsam.length > 1 ? (
                <IconButton label="Zeitraum entfernen" onClick={() => gemeinsamSetzen(gemeinsam.filter((_, k) => k !== i))} disabled={readOnly}>
                  <X className="h-4 w-4" />
                </IconButton>
              ) : null}
              {i === gemeinsam.length - 1 ? (
                <IconButton
                  label="Weiteren Zeitraum"
                  onClick={() => {
                    const f = Math.min(toMin(r[1]) + 60, 22 * 60);
                    gemeinsamSetzen([...gemeinsam, [fromMin(f), fromMin(Math.min(f + 120, 23 * 60))]]);
                  }}
                  disabled={readOnly}
                >
                  <Plus className="h-4 w-4" />
                </IconButton>
              ) : null}
            </div>
          ))}
          <p className={`text-xs ${gemeinsamStarts.length ? "text-[color:var(--muted)]" : "font-medium text-rose-700"}`}>
            {gemeinsamStarts.length
              ? `${gemeinsamStarts.length} ${gemeinsamStarts.length === 1 ? "Startzeit" : "Startzeiten"} je Tag: ${gemeinsamStarts.length > 6 ? `${hm(gemeinsamStarts[0])}, ${hm(gemeinsamStarts[1])} … ${hm(gemeinsamStarts[gemeinsamStarts.length - 1])}` : gemeinsamStarts.map(hm).join(", ")} Uhr`
              : "Zeitraum kürzer als ein Termin, hier wird nichts angeboten."}
          </p>
        </div>
        <button type="button" onClick={() => setEinzeln(true)} className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-[color:var(--brand)] hover:underline" data-tage-einzeln>
          Tage einzeln einstellen
        </button>
      </fieldset>
      ) : (
      <fieldset>
        <legend className="text-sm font-medium">Zeiten je Wochentag</legend>
        <ul className="mt-2 divide-y divide-[color:var(--border)]">
          {DAYS.map(([d, label]) => {
            const ranges = days[d] ?? [];
            // Beschrifteter Knopf am ersten Tag mit Zeiten (UX, Ole 15.11.2026: das Kopier-Symbol allein wurde übersehen)
            const ersterTag = DAYS.find(([k]) => (days[k] ?? []).length)?.[0] === d;
            const all = [...new Set(ranges.flatMap((r) => starts(r, step, duration)))].sort();
            return (
              <li key={d} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:gap-3" data-day={d}>
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    ranges.length ? "bg-[color:var(--brand)] text-white" : "bg-[color:var(--surface-sunken,#f1f5f9)] text-[color:var(--muted)]"
                  }`}
                >
                  {label}
                </span>
                <div className="min-w-0 flex-1 space-y-2">
                  {ranges.length === 0 ? (
                    <div className="flex h-9 items-center gap-2">
                      <span className="text-sm text-[color:var(--muted)]">Keine Termine</span>
                      <IconButton label={`Zeiten für ${label} hinzufügen`} onClick={() => add(d)} disabled={readOnly}>
                        <Plus className="h-4 w-4" />
                      </IconButton>
                    </div>
                  ) : (
                    ranges.map((r, i) => (
                      <div key={i} className="flex items-center gap-1.5 sm:flex-wrap">
                        <TimeSelect value={r[0]} onChange={(v) => update(d, i, 0, v)} max="23:45" ariaLabel={`${label} von`} className="w-[6.5rem] sm:w-[7.25rem]" disabled={readOnly} />
                        <span className="hidden text-[color:var(--muted)] sm:inline">bis</span>
                        <TimeSelect
                          value={r[1]}
                          onChange={(v) => update(d, i, 1, v)}
                          min={fromMin(Math.min(toMin(r[0]) + 15, 1440))}
                          max="24:00"
                          ariaLabel={`${label} bis`}
                          className="w-[6.5rem] sm:w-[7.25rem]"
                          disabled={readOnly}
                        />
                        <IconButton label={`Zeitraum bei ${label} entfernen`} onClick={() => setDay(d, ranges.filter((_, k) => k !== i))} disabled={readOnly}>
                          <X className="h-4 w-4" />
                        </IconButton>
                        {i === 0 ? (
                          <>
                            <IconButton label={`Weiteren Zeitraum für ${label}`} onClick={() => add(d)} disabled={readOnly}>
                              <Plus className="h-4 w-4" />
                            </IconButton>
                            <span className="hidden sm:contents">
                              <IconButton label={`Zeiten von ${label} auf alle Tage mit Terminen übertragen`} onClick={() => copyToAll(d)} disabled={readOnly}>
                                <Copy className="h-4 w-4" />
                              </IconButton>
                            </span>
                          </>
                        ) : null}
                      </div>
                    ))
                  )}
                  {ersterTag && !readOnly && DAYS.filter(([k]) => (days[k] ?? []).length).length > 1 ? (
                    <button type="button" onClick={() => copyToAll(d)} className="inline-flex items-center gap-1 text-xs font-semibold text-[color:var(--brand)] hover:underline" data-zeiten-uebertragen>
                      <Copy className="h-3.5 w-3.5" /> Diese Zeiten für alle Tage mit Terminen übernehmen
                    </button>
                  ) : null}
                  {ranges.length ? (
                    <p className={`text-xs ${all.length ? "text-[color:var(--muted)]" : "font-medium text-rose-700"}`}>
                      {all.length
                        ? `${all.length} ${all.length === 1 ? "Startzeit" : "Startzeiten"}: ${all.length > 6 ? `${hm(all[0])}, ${hm(all[1])} … ${hm(all[all.length - 1])}` : all.map(hm).join(", ")} Uhr`
                        : "Zeitraum kürzer als ein Termin, hier wird nichts angeboten."}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </fieldset>
      )}
      <p className="rounded-[var(--radius-md)] bg-[color:var(--surface-sunken,#f8fafc)] px-4 py-3 text-sm">
        {source === "allianz"
          ? "Halten Sie diese Zeiten in Ihrem Allianz-Kalender frei. Blocken Sie sie dort bitte nicht, sonst zeigt Ihr Online-Kalender sie als belegt und wir können sie nicht anbieten."
          : source === "ohne"
            ? "Eigene Termine in diesen Zeiten leiten Sie an Ihre Termin-Adresse weiter, dann bieten wir dort keine Termine an."
            : source === "ics"
            ? "Tragen Sie diese Zeiten als Serie „Leadtermine“ in Ihren Allianz-Kalender ein und stellen Sie „Anzeigen als: Frei“ ein. So bucht dort niemand anderes hinein, und wir sehen die Zeiten weiter als frei."
            : "Termine werden nur angeboten, wenn Sie in Ihrem Kalender frei sind. Wenn Sie diese Zeiten dort markieren möchten (z. B. als Serie „Leadtermine“), dann nur mit „Anzeigen als: Frei“."}
      </p>
      {!nurBeiAenderung ? (
        <div className="flex flex-wrap items-center gap-3">
          <Submit pending={pending} disabled={readOnly} variant={zweitrangig ? "secondary" : "primary"}>
            Zeiten speichern
          </Submit>
          <Result state={state} />
        </div>
      ) : !readOnly && (standVon(duration, step, days) !== gespeichert || pending || state.error) ? (
        <div
          className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] border border-[color:var(--border)] bg-white/95 px-4 py-3 shadow-[var(--shadow-md)] backdrop-blur md:bottom-4"
          data-zeiten-speichern
        >
          <span className="min-w-0 flex-1 text-sm">{state.error ? <Result state={state} /> : "Ungespeicherte Änderungen"}</span>
          <Submit pending={pending}>Zeiten speichern</Submit>
        </div>
      ) : (
        <Result state={state} />
      )}
    </form>
  );
}

// ─── Zeit blockieren ────────────────────────────────────────────────────

/**
 * Persönliche Termin-Adresse mit Kurzanleitung (App-Kalender, lib/calendar/termin-weiterleitung.ts): Einladung
 * weiterleiten oder die Adresse als Teilnehmer einladen, dann ist die Zeit belegt. Anleitung für Outlook, iPhone und
 * Gmail aufklappbar (Ole, 25.11.2026: nicht als langer Text). Einrichtung und „Mein Kalender“ nutzen dieselbe Box.
 */
export function TerminAdresseHilfe({ adresse }: { adresse: string }) {
  return (
    <div className="space-y-2 rounded-[var(--radius-md)] bg-[color:var(--surface-sunken,#f1f5f9)] p-3" data-termin-weiterleitung>
      <p className="text-sm font-medium">Eigene Termine blockieren: an diese Adresse weiterleiten oder sie als Teilnehmer einladen</p>
      <CopyField value={adresse} />
      <details className="group/hilfe text-sm" data-termin-anleitung>
        <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1 font-medium text-[color:var(--brand)] [&::-webkit-details-marker]:hidden">
          So geht es in Outlook, iPhone und Gmail
          <ChevronDown className="h-4 w-4 transition group-open/hilfe:rotate-180" />
        </summary>
        <dl className="mt-1 space-y-2">
          <div>
            <dt className="font-medium">Outlook</dt>
            <dd className="text-[color:var(--muted)]">
              Termin öffnen, <b>Weiterleiten</b>, Adresse einfügen, senden. Bei neuen Terminen die Adresse gleich unter <b>Teilnehmer</b> eintragen.
            </dd>
          </div>
          <div>
            <dt className="font-medium">iPhone (Kalender)</dt>
            <dd className="text-[color:var(--muted)]">
              Termin öffnen, <b>Bearbeiten</b>, <b>Teilnehmer</b>, Adresse einfügen, <b>Fertig</b>.
            </dd>
          </div>
          <div>
            <dt className="font-medium">Gmail (Google Kalender)</dt>
            <dd className="text-[color:var(--muted)]">
              Termin öffnen, bei <b>Gäste hinzufügen</b> die Adresse eintragen, <b>Speichern</b> und Einladung <b>senden</b>.
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-[color:var(--muted)]">Wir übernehmen nur Beginn und Ende. Absagen und Verschieben genauso, dann passen wir die Zeit an.</p>
      </details>
    </div>
  );
}

const fmtBlock = (start: Date, end: Date) => {
  const day = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }).format(start);
  const t = (d: Date) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(d);
  return `${day}, ${t(start)} bis ${t(end)} Uhr`;
};

export function BlockTimes({
  blocks,
  addAction,
  deleteAction,
  readOnly,
  hidden,
  terminAdresse,
}: {
  blocks: Array<{ id: string; startsAt: Date; endsAt: Date; note: string | null; quelle?: string | null }>;
  addAction: FormAction;
  deleteAction: PlainAction;
  readOnly: boolean;
  hidden?: Record<string, string>;
  /**
   * Persönliche Termin-Adresse (App-Kalender, Ole 21.11.2026, lib/calendar/termin-weiterleitung.ts): weitergeleitete
   * Outlook-Einladungen blockieren die Zeit automatisch. Nur ohne Google/Outlook-Verbindung.
   */
  terminAdresse?: string | null;
}) {
  const [state, formAction, pending] = useActionState<SourceResult, FormData>(addAction, {});
  const [blockFrom, setBlockFrom] = useState("09:00");
  const [blockTo, setBlockTo] = useState("17:00");
  // Selten gebraucht: Formular erst auf Knopfdruck (wie „Pause planen“, 16.11.2026)
  const [offen, setOffen] = useState(false);
  const hiddenInputs = hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null;
  return (
    <div className="space-y-4">
      {terminAdresse ? <TerminAdresseHilfe adresse={terminAdresse} /> : null}
      {!offen && !state.error && !state.ok ? (
        <button type="button" disabled={readOnly} onClick={() => setOffen(true)} className={buttonClass("secondary", "md")} data-block-oeffnen>
          Zeit blockieren
        </button>
      ) : (
      <form action={formAction} className="space-y-3">
        {hiddenInputs}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
          <label className="text-sm font-medium">
            Datum
            <input name="date" type="date" required className={`${input} mt-1`} />
          </label>
          <div className="text-sm font-medium">
            von
            <TimeSelect name="from" value={blockFrom} onChange={setBlockFrom} max="23:45" ariaLabel="Blockieren von" className="mt-1 block w-full" />
          </div>
          <div className="text-sm font-medium">
            bis
            <TimeSelect name="to" value={blockTo} onChange={setBlockTo} min={fromMin(Math.min(toMin(blockFrom) + 15, 1440))} max="24:00" ariaLabel="Blockieren bis" className="mt-1 block w-full" />
          </div>
        </div>
        <input aria-label="Notiz (optional)" name="note" placeholder="Notiz (optional), z. B. Arzttermin" maxLength={120} className={input} />
        <div className="flex flex-wrap items-center gap-3">
          <Submit pending={pending} disabled={readOnly} variant="secondary">
            Zeit blockieren
          </Submit>
          <Result state={state} />
        </div>
      </form>
      )}
      {blocks.length ? (
        <ul className="divide-y divide-[color:var(--border)] rounded-[var(--radius-md)] border border-[color:var(--border)]">
          {blocks.map((b) => (
            <li key={b.id} className="flex items-center gap-3 px-4 py-2.5 text-[15px]">
              <span className="min-w-0 flex-1">
                {fmtBlock(new Date(b.startsAt), new Date(b.endsAt))}
                {b.note ? <span className="block truncate text-sm text-[color:var(--muted)]">{b.note}</span> : null}
                {b.quelle === "weitergeleitet" ? <span className="block text-sm text-[color:var(--muted)]">weitergeleitet</span> : null}
              </span>
              <form action={deleteAction}>
                {hiddenInputs}
                <input type="hidden" name="id" value={b.id} />
                <button type="submit" disabled={readOnly} className={buttonClass("ghost", "sm")} aria-label="Blockierung löschen">
                  <Trash2 className="h-4 w-4" /> Löschen
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// ─── Quellen ────────────────────────────────────────────────────────────

export type SourceStatus = {
  native: { connected: boolean; label: string | null; account?: string | null; app?: boolean };
  hasIcs: boolean;
  /** „Ich habe keinen Online-Kalender“ gewählt (25.11.2026) */
  ohneOnlineKalender?: boolean;
  allianz: { orgName: string; templateName: string; durationMin: number; lastError: string | null; abFruehestemTag?: boolean } | null;
};

/** Allianz-Online-Kalender verbunden: Vertretung, Termin-Art, ggf. letzter Fehler, trennen. */
export function AllianzVerbunden({
  allianz,
  disconnectAction,
  readOnly,
  hidden,
  appKalender = false,
}: {
  allianz: NonNullable<SourceStatus["allianz"]>;
  disconnectAction: PlainAction;
  readOnly: boolean;
  hidden?: Record<string, string>;
  /** Buchungen über den App-Kalender (Einladung per Mail) */
  appKalender?: boolean;
}) {
  return (
    <div className="space-y-2 text-sm" data-allianz-verbunden>
      <p className="flex items-start gap-1.5 font-medium text-emerald-700">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Verbunden{allianz.orgName ? `: ${allianz.orgName}` : ""}. Termin-Art „{allianz.templateName}“ ({allianz.durationMin} Min.).
          {appKalender ? " Neue Termine bekommen Sie als Einladung per Mail." : ""}
        </span>
      </p>
      {allianz.abFruehestemTag ? <p className="text-[color:var(--muted)]">Termine bietet die App ab dem frühesten Buchungstag Ihres Allianz-Kalenders an.</p> : null}
      {allianz.lastError ? <p className="text-rose-700">Letzter Abruf fehlgeschlagen: {allianz.lastError} Wir kümmern uns darum.</p> : null}
      <form action={disconnectAction}>
        {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
        <button type="submit" disabled={readOnly} className={buttonClass("ghost", "sm")}>
          Verbindung trennen
        </button>
      </form>
    </div>
  );
}

export function AllianzForm({ action, readOnly, hidden, onUseIcs }: { action: FormAction; readOnly: boolean; hidden?: Record<string, string>; onUseIcs?: () => void }) {
  const [state, formAction, pending] = useActionState<SourceResult, FormData>(action, {});
  return (
    <form action={formAction} className="space-y-3" data-allianz-form>
      {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
      <div>
        <label className="block text-[15px] font-medium" htmlFor="vertretung">
          Ihre Allianz-Vertreternummer
        </label>
        {/* Einrichtung Herr Lohmann (20.11.2026): nur die Vertreternummer funktioniert bei der Allianz */}
        <p className="mt-1 text-sm text-[color:var(--muted)]">
          Auf Ihrer Vertreter-Seite auf „Termin vereinbaren“ tippen: Die Nummer steht in der Adresse nach <b>vtnr=</b>.
        </p>
      </div>
      <input id="vertretung" name="vertretung" className={input} placeholder="z. B. 101511203" autoComplete="off" />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="consent" className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--brand)]" />
        <span>Ich stimme zu, dass performancegrowth meine freien Termine aus meinem Allianz-Online-Kalender abruft.</span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Submit pending={pending} disabled={readOnly}>
          Allianz-Online-Kalender verbinden
        </Submit>
        <Result state={state} />
      </div>
      {state.next === "ics" && onUseIcs ? (
        <button type="button" onClick={onUseIcs} className={buttonClass("secondary", "sm")} data-allianz-ics>
          Kalender-Link (ICS) nutzen
        </button>
      ) : null}
    </form>
  );
}

export function IcsForm({ action, readOnly, hidden }: { action: FormAction; readOnly: boolean; hidden?: Record<string, string> }) {
  const [state, formAction, pending] = useActionState<SourceResult, FormData>(action, {});
  return (
    <form action={formAction} className="space-y-3">
      {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
      <ol className="list-decimal space-y-1.5 pl-5 text-[15px]">
        <li>Outlook im Browser öffnen, oben rechts auf das Zahnrad (Einstellungen).</li>
        <li>
          <b>Kalender → Freigegebene Kalender → Kalender veröffentlichen</b>.
        </li>
        <li>
          Ihren Kalender und <b>„Kann sehen, wann ich beschäftigt bin“</b> wählen, dann <b>Veröffentlichen</b>.
        </li>
        <li>
          Den <b>ICS-Link</b> kopieren und hier einfügen.
        </li>
      </ol>
      {/* Ole, 20.11.2026: bei Allianz fehlt „Freigegebene Kalender“ (Veröffentlichen von der IT gesperrt) */}
      <p className="text-sm text-[color:var(--muted)]">
        Fehlt „Freigegebene Kalender“ (bei Allianz oft gesperrt)? Dann den <b>Allianz-Online-Kalender</b> verbinden oder feste Beratungszeiten eintragen.
      </p>
      <input aria-label="Kalender-Link (ICS-Adresse)" name="icsUrl" className={input} placeholder="https://outlook.office365.com/owa/calendar/…/calendar.ics" autoComplete="off" />
      <p className="text-sm text-[color:var(--muted)]">Wir sehen damit nur, wann Sie belegt sind, keine Inhalte.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Submit pending={pending} disabled={readOnly}>
          Link speichern
        </Submit>
        <Result state={state} />
      </div>
    </form>
  );
}

/**
 * „Ihr Kalender“ (Inhaber = Kalender des Kundenkontos): Google/Outlook verbinden
 * oder trennen. Darunter zugeklappt „Andere Quelle für freie Zeiten“ (ICS-Link,
 * Allianz-Online-Kalender) für Fälle, in denen wir den Kalender nicht direkt
 * lesen dürfen; Termine landen trotzdem im verbundenen Google-/Outlook-Kalender.
 */
export function SourcePicker({
  status,
  readOnly,
  connectLinks,
  icsAction,
  removeIcsAction,
  allianzAction,
  disconnectAllianzAction,
  disconnectNativeAction,
  hidden,
  allianzOption = true,
  ohneAllianz = false,
  ohneKalenderAction,
  beratungszeiten,
  einladungAn,
  terminAdresse,
}: {
  status: SourceStatus;
  readOnly: boolean;
  connectLinks: { google: string; microsoft: string };
  icsAction: FormAction;
  removeIcsAction: PlainAction;
  allianzAction: FormAction;
  disconnectAllianzAction: PlainAction;
  /** Google/Outlook-Kalender trennen (optional). */
  disconnectNativeAction?: PlainAction;
  hidden?: Record<string, string>;
  /** Allianz-Online-Kalender anbieten (nicht für Makler, außer schon verbunden). */
  allianzOption?: boolean;
  /** Allianz-Kalender steht schon darüber (Einrichtung für Allianz-Vertreter): hier nur Google, Outlook und Kalender-Link */
  ohneAllianz?: boolean;
  /** „Ich habe keinen Online-Kalender“ anbieten (alle Gesellschaften, 25.11.2026) */
  ohneKalenderAction?: FormAction;
  /** Beratungszeiten als Text, z. B. „Mo bis Fr, 10 bis 17 Uhr“ (Formular darunter unter #beratungszeiten) */
  beratungszeiten?: string | null;
  /** Adresse, an die Einladungen gehen */
  einladungAn?: string | null;
  /** Persönliche Termin-Adresse (nur App-Kalender), mit Kurzanleitung */
  terminAdresse?: string | null;
}) {
  // Ein Weg für „kein Google oder Outlook“ (Usability-Check 25.11.2026, U8): eine Frage, zwei Antworten
  // (Firmenkalender bzw. gar kein Online-Kalender) statt „Ich habe keinen Online-Kalender“ neben „Andere Quelle“.
  const [ohneOffen, setOhneOffen] = useState(false);
  const [anderswo, setAnderswo] = useState<"firma" | "ohne" | null>(null);
  const showAllianz = !ohneAllianz && (allianzOption || !!status.allianz);
  const [way, setWay] = useState<"ics" | "allianz">(status.allianz ? "allianz" : status.hasIcs || !showAllianz ? "ics" : "allianz");
  const hiddenInputs = hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null;
  const otherActive = status.hasIcs || !!status.allianz;
  const options: Array<["ics" | "allianz", string, string, boolean]> = [
    ["ics", "Kalender-Link (ICS)", "Ein veröffentlichter Link zeigt uns, wann Sie belegt sind.", status.hasIcs],
  ];
  if (showAllianz) options.unshift(["allianz", "Allianz-Online-Kalender", "Wir lesen Ihre freien Termine aus der Online-Terminbuchung Ihrer Vertreter-Seite.", !!status.allianz]);
  const firmenkalender = (
    <>
          {options.length > 1 ? (
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
          {options.map(([k, title, text, active]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={way === k}
              onClick={() => setWay(k)}
              className={`rounded-[var(--radius-md)] border px-4 py-3 text-left transition ${
                way === k ? "border-[color:var(--brand)] bg-[#EFF6FF]" : "border-[color:var(--border)] bg-white hover:border-[color:var(--border-strong)]"
              }`}
            >
              <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                {title}
                {active ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-label="eingerichtet" /> : null}
              </span>
              <span className="mt-1 block text-sm text-[color:var(--muted)]">{text}</span>
            </button>
          ))}
        </div>
      ) : null}

      {way === "ics" ? (
        status.hasIcs ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> Kalender-Link hinterlegt
            </span>
            <form action={removeIcsAction}>
              {hiddenInputs}
              <button type="submit" disabled={readOnly} className={buttonClass("ghost", "sm")}>
                Entfernen
              </button>
            </form>
          </div>
        ) : (
          <IcsForm action={icsAction} readOnly={readOnly} hidden={hidden} />
        )
      ) : null}

      {way === "allianz" ? (
        status.allianz ? (
          <AllianzVerbunden allianz={status.allianz} disconnectAction={disconnectAllianzAction} readOnly={readOnly} hidden={hidden} />
        ) : (
          <AllianzForm action={allianzAction} readOnly={readOnly} hidden={hidden} onUseIcs={() => setWay("ics")} />
        )
      ) : null}
    </>
  );
  const nichtsVerbunden = !status.native.app && !status.native.connected;
  return (
    <div className="space-y-4">
      <div className="rounded-[var(--radius-md)] border border-[color:var(--border)] p-4" data-ihr-kalender>
        {status.native.app ? (
          <div className="space-y-3">
            <span className="flex items-start gap-1.5 text-[15px] font-medium text-emerald-700" data-app-kalender>
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0">
                Termine bekommen Sie als Einladung {einladungAn ? "an " : "per Mail"}
                {einladungAn ? <span className="inline-block max-w-full break-all">{einladungAn}</span> : null}
              </span>
            </span>
            {status.ohneOnlineKalender && beratungszeiten ? (
              <p className="text-sm text-[color:var(--muted)]" data-ohne-kalender-zeiten>
                Leads buchen in Ihren Beratungszeiten: <b className="text-[color:var(--foreground)]">{beratungszeiten}</b>.{" "}
                <a href="#beratungszeiten" className="font-medium text-[color:var(--brand)] hover:underline">
                  Ändern
                </a>
              </p>
            ) : null}
            {terminAdresse ? <TerminAdresseHilfe adresse={terminAdresse} /> : null}
            <p className="text-sm text-[color:var(--muted)]">
              Lieber direkt im Kalender?{" "}
              <a href={connectLinks.google} className={`font-medium text-[color:var(--brand)] hover:underline ${readOnly ? "pointer-events-none opacity-60" : ""}`}>
                Google
              </a>{" "}
              oder{" "}
              <a href={connectLinks.microsoft} className={`font-medium text-[color:var(--brand)] hover:underline ${readOnly ? "pointer-events-none opacity-60" : ""}`}>
                Outlook
              </a>{" "}
              verbinden.
            </p>
          </div>
        ) : status.native.connected ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5 text-[15px] font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="min-w-0">
                {status.native.label ?? "Kalender"} verbunden{status.native.account ? ": " : ""}
                {/* Adresse als Ganzes umbrechen (am Handy in die nächste Zeile statt mitten im Wort) */}
                {status.native.account ? <span className="inline-block max-w-full break-all">{status.native.account}</span> : null}
              </span>
            </span>
            {disconnectNativeAction && !readOnly ? (
              <form action={disconnectNativeAction}>
                {hiddenInputs}
                <button type="submit" className={buttonClass("ghost", "sm")}>
                  Trennen
                </button>
              </form>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-[color:var(--muted)]">Verbinden Sie Ihren Kalender. Termine landen dann nur in Ihren freien Zeiten direkt dort.</p>
            <div className="flex flex-wrap gap-2">
              <a href={connectLinks.google} className={buttonClass(ohneAllianz || ohneOffen ? "secondary" : "primary", "md", readOnly ? "pointer-events-none opacity-60" : "")}>
                Google-Kalender verbinden
              </a>
              <a href={connectLinks.microsoft} className={buttonClass("secondary", "md", readOnly ? "pointer-events-none opacity-60" : "")}>
                Outlook / Microsoft 365 verbinden
              </a>
            </div>
            {/* Ohne Allianz-Weg darüber: eine Frage für alle, die kein Google oder Outlook haben */}
            {ohneKalenderAction || !ohneAllianz ? (
              <div data-ohne-kalender>
                <button
                  type="button"
                  aria-expanded={ohneOffen || otherActive}
                  onClick={() => setOhneOffen(!ohneOffen)}
                  className="inline-flex min-h-10 items-center gap-1 text-left text-sm font-semibold text-[color:var(--brand)] hover:underline"
                  data-ohne-kalender-oeffnen
                >
                  Kein Google- oder Outlook-Kalender?
                  <ChevronDown className={`h-4 w-4 transition ${ohneOffen || otherActive ? "rotate-180" : ""}`} />
                </button>
                {ohneOffen || otherActive ? (
                  <div className="mt-2 space-y-3 border-t border-[color:var(--border)] pt-3">
                    {ohneKalenderAction && !ohneAllianz ? (
                      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Wo stehen Ihre Termine?">
                        {(
                          [
                            ["firma", "In einem Firmenkalender", showAllianz ? "z. B. Allianz-Online-Kalender oder Kalender-Link" : "über einen Kalender-Link"],
                            ["ohne", "Ich habe keinen Online-Kalender", "Termine kommen als Einladung per Mail"],
                          ] as const
                        ).map(([k, title, text]) => {
                          const an = (anderswo ?? (otherActive ? "firma" : null)) === k;
                          return (
                            <button
                              key={k}
                              type="button"
                              role="radio"
                              aria-checked={an}
                              onClick={() => setAnderswo(k)}
                              className={`rounded-[var(--radius-md)] border px-4 py-3 text-left transition ${
                                an ? "border-[color:var(--brand)] bg-[#EFF6FF]" : "border-[color:var(--border)] bg-white hover:border-[color:var(--border-strong)]"
                              }`}
                              data-anderswo={k}
                            >
                              <span className="block text-[15px] font-semibold">{title}</span>
                              <span className="mt-1 block text-sm text-[color:var(--muted)]">{text}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                    {ohneKalenderAction && (ohneAllianz || (anderswo ?? (otherActive ? "firma" : null)) === "ohne") ? (
                      <OhneOnlineKalender
                        action={ohneKalenderAction}
                        readOnly={readOnly}
                        hidden={hidden}
                        beratungszeiten={beratungszeiten ?? null}
                        einladungAn={einladungAn ?? null}
                      />
                    ) : null}
                    {!ohneAllianz && (!ohneKalenderAction || (anderswo ?? (otherActive ? "firma" : null)) === "firma") ? firmenkalender : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </div>

      {ohneAllianz ? (
        // Allianz-Vertreter: Kalender-Link flach statt in einem zweiten Aufklapper (alles liegt schon unter „Anderen Kalender verbinden“)
        <div className="space-y-3 rounded-[var(--radius-md)] border border-[color:var(--border)] p-4" data-kalender-link>
          <p className="text-[15px] font-medium">Kalender-Link (ICS)</p>
          {status.hasIcs ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> Kalender-Link hinterlegt
              </span>
              <form action={removeIcsAction}>
                {hiddenInputs}
                <button type="submit" disabled={readOnly} className={buttonClass("ghost", "sm")}>
                  Entfernen
                </button>
              </form>
            </div>
          ) : (
            <IcsForm action={icsAction} readOnly={readOnly} hidden={hidden} />
          )}
        </div>
      ) : nichtsVerbunden ? null : (
      <details open={otherActive} className="group rounded-[var(--radius-md)] border border-[color:var(--border)] [&>summary::-webkit-details-marker]:hidden">
        <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
          <span className="flex items-center gap-1.5 text-[15px] font-medium">
            Andere Quelle für freie Zeiten
            {otherActive ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-label="eingerichtet" /> : null}
          </span>
          <span className="text-sm text-[color:var(--muted)] group-open:hidden">{showAllianz ? "z. B. Allianz-Kalender" : "Kalender-Link"}</span>
        </summary>
        <div className="space-y-3 border-t border-[color:var(--border)] p-4">
          <p className="text-sm text-[color:var(--muted)]">
            Dürfen wir Ihren Firmenkalender nicht direkt lesen, erkennen wir Ihre belegten Zeiten auch so.
            {status.native.connected ? " Termine tragen wir trotzdem in den oben verbundenen Kalender ein." : status.native.app ? " Termine kommen weiter als Einladung per Mail." : ""}
          </p>
          {firmenkalender}
        </div>
      </details>
      )}
    </div>
  );
}

/**
 * „Ich habe keinen Online-Kalender“ (Ole, 25.11.2026, z. B. Vertreter ohne freigegebenen Firmenkalender): App-Kalender
 * mit festen Beratungszeiten. Gebuchte Termine kommen als Einladung per Mail, eigene Termine blockiert der Vermittler per
 * Weiterleitung an seine Termin-Adresse. Aufgeklappt wird die Wahl zur Hauptaktion (Google/Outlook werden zweitrangig).
 * Seit 25.11.2026 eine der zwei Antworten auf „Kein Google- oder Outlook-Kalender?“ (SourcePicker).
 */
function OhneOnlineKalender({
  action,
  readOnly,
  hidden,
  beratungszeiten,
  einladungAn,
}: {
  action: FormAction;
  readOnly: boolean;
  hidden?: Record<string, string>;
  beratungszeiten: string | null;
  einladungAn: string | null;
}) {
  const [state, formAction, pending] = useActionState<SourceResult, FormData>(action, {});
  return (
    <div data-ohne-kalender-form>
        <form action={formAction} className="space-y-3">
          {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
          <ul className="space-y-2 text-sm">
            <li className="flex items-start gap-2">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--muted)]" />
              <span className="min-w-0">
                Gebuchte Termine kommen als Kalendereinladung an {einladungAn ? <b className="inline-block max-w-full break-all">{einladungAn}</b> : "Ihre E-Mail-Adresse"}.
              </span>
            </li>
            {beratungszeiten ? (
              <li className="flex items-start gap-2">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--muted)]" />
                <span className="min-w-0">
                  Leads buchen in Ihren Beratungszeiten: <b>{beratungszeiten}</b>.{" "}
                  <a href="#beratungszeiten" className="font-medium text-[color:var(--brand)] hover:underline">
                    Ändern
                  </a>
                </span>
              </li>
            ) : null}
            <li className="flex items-start gap-2">
              <Forward className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--muted)]" />
              <span className="min-w-0">Eigene Termine blockieren Sie, indem Sie sie an Ihre persönliche Termin-Adresse weiterleiten.</span>
            </li>
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <Submit pending={pending} disabled={readOnly}>
              Ohne Online-Kalender starten
            </Submit>
            <Result state={state} />
          </div>
        </form>
    </div>
  );
}

/** Team-Karte: Berater per E-Mail ans Verbinden erinnern. */
export function RemindButton({ action, userId, readOnly }: { action: FormAction; userId: string; readOnly: boolean }) {
  const [state, formAction, pending] = useActionState<SourceResult, FormData>(action, {});
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <button type="submit" disabled={pending || readOnly || !!state.ok} className={buttonClass("secondary", "sm")}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {state.ok ? "Erinnert" : "Erinnern"}
      </button>
      {state.error ? <span role="alert" className="text-xs font-medium text-rose-700">{state.error}</span> : null}
    </form>
  );
}

// ─── Admin: Termin-Art / Person ─────────────────────────────────────────

export function AllianzTemplateForm({
  templates,
  resources,
  templateId,
  resourceId,
  action,
  hidden,
}: {
  templates: Array<{ id: string; name: string; durationMin: number }>;
  resources: Array<{ id: string; name: string }>;
  templateId: string;
  resourceId: string | null;
  action: FormAction;
  hidden: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState<SourceResult, FormData>(action, {});
  return (
    <form action={formAction} className="space-y-3">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label className="block text-sm font-medium">
        Termin-Art
        <select name="templateId" defaultValue={templateId} className={`${input} mt-1`}>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({t.durationMin} Min.)
            </option>
          ))}
        </select>
      </label>
      {resources.length > 1 ? (
        <label className="block text-sm font-medium">
          Nur freie Zeiten von
          <select name="resourceId" defaultValue={resourceId ?? ""} className={`${input} mt-1`}>
            <option value="">allen Beratern der Vertretung</option>
            {resources.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Submit pending={pending} variant="secondary">
          Übernehmen
        </Submit>
        <Result state={state} />
      </div>
    </form>
  );
}

/**
 * Fester Video-Link für Videotermine (Ole, 20.11.2026: Webex-Link gehört unbedingt ins Onboarding). Ohne Google/Outlook
 * (App-Kalender) gibt es sonst keinen Link; mit Google/Outlook ersetzt er Meet bzw. Teams.
 */
export function VideoRaumForm({
  action,
  readOnly,
  initial,
  weg,
  teamsLinkFehlt = false,
  hauptaktion = false,
  allianz,
}: {
  /** Allianz-Vertreter: Webex-Beispiel und Webex-Anleitung; sonst neutral (Ole, 19.12.2026). Ohne Angabe wie bisher. */
  allianz?: boolean;
  action: FormAction;
  readOnly: boolean;
  initial: string | null;
  /** Woher der Videoraum kommt (lib/video-raum.ts): Hinweis erst dringend, wenn ein Weg ohne Google/Microsoft gewählt ist */
  weg: VideoWeg;
  teamsLinkFehlt?: boolean;
  /** Eigener Bildschirm in der geführten Einrichtung: Titel steht darüber (Beschriftung nur für Bildschirmleser), Speichern blau */
  hauptaktion?: boolean;
}) {
  const [state, formAction, pending] = useActionState<SourceResult, FormData>(action, {});
  const hinweis = videoLinkHinweis(weg, !!initial, teamsLinkFehlt);
  return (
    <form action={formAction} className="space-y-2" data-video-raum data-video-weg={weg}>
      <label className={hauptaktion ? "sr-only" : "block text-[15px] font-medium"} htmlFor="videoRoomUrl">
        Ihr Link für Videotermine (z. B. Teams, Google Meet oder Webex)
      </label>
      {hauptaktion && !hinweis.dringend ? null : (
        <p className={hinweis.dringend ? "text-sm font-medium text-amber-700" : "text-sm text-[color:var(--muted)]"} data-video-hinweis>
          {hinweis.text}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="videoRoomUrl" name="videoRoomUrl" inputMode="url" defaultValue={initial ?? ""} className={input} placeholder={allianz === false ? "https://zoom.us/j/… oder Teams-Link" : "https://allianz.webex.com/meet/vorname.nachname"} autoComplete="off" />
        {/* Nebenaktion im Kalender-Schritt: blau ist dort nur „Kalender verbinden“ bzw. „Zeiten speichern“ */}
        <Submit pending={pending} disabled={readOnly} variant={hauptaktion ? "primary" : "secondary"}>
          Speichern
        </Submit>
      </div>
      {allianz === false ? null : <WebexAnleitung />}
      <Result state={state} />
    </form>
  );
}

// ─── Berater: Termine per Einladung an die Allianz-Adresse (21.11.2026) ─

/**
 * Person im Allianz-Online-Kalender der Agentur wählen (lib/calendar/berater-allianz.ts). Berater selbst („Mein
 * Kalender“), Inhaber im Team und Admin in der Kundenakte nutzen dasselbe Formular; `hidden` trägt userId/customerId.
 */
export function BeraterAllianzForm({
  action,
  resources,
  resourceId,
  email,
  readOnly,
  hidden,
  frage = "Wer sind Sie im Allianz-Online-Kalender?",
  kompakt = false,
}: {
  action: FormAction;
  resources: Array<{ id: string; name: string }>;
  resourceId: string | null;
  email: string;
  readOnly: boolean;
  hidden?: Record<string, string>;
  frage?: string;
  /** Inhaber/Admin: zweitrangiger Knopf, Auswahl „keine“ zum Entfernen */
  kompakt?: boolean;
}) {
  const [state, formAction, pending] = useActionState<SourceResult, FormData>(action, {});
  return (
    <form action={formAction} className="space-y-3" data-berater-allianz>
      {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
      <label className="block text-[15px] font-medium">
        {frage}
        <select name="resourceId" defaultValue={resourceId ?? ""} required={!kompakt} className={`${input} mt-1`}>
          <option value="">{kompakt ? "keine" : "Bitte wählen"}</option>
          {resources.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-[15px] font-medium">
        Einladung an
        <input name="email" type="email" defaultValue={email} autoComplete="email" className={`${input} mt-1`} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Submit pending={pending} disabled={readOnly} variant={kompakt ? "secondary" : "primary"}>
          Speichern
        </Submit>
        <Result state={state} />
      </div>
    </form>
  );
}
