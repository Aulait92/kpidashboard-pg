"use client";

// Filter im Pipedrive-Stil: Suchfeld + Chips. Ein Chip zeigt „Kunde ▾“, aktiv
// „Kunde: Müller ×“. Auswahl gilt sofort (URL-Parameter), ohne „Filtern“-Knopf.

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { autoFokus } from "@/lib/autofokus";

/** `kurz`: Text im aktiven Chip, wenn er anders lauten soll als in der Auswahl („Ohne Verlorene“). */
export type FilterOption = { value: string; label: string; hint?: string; kurz?: string };
export type FilterField =
  | {
      kind: "select";
      key: string;
      label: string;
      options: FilterOption[];
      /**
       * Wert ohne URL-Parameter (Chip ist dann schon aktiv, z. B. „Ohne Verlorene“). Ein Tipp auf × schreibt
       * `leer` in die URL, damit der Filter auch beim Neuladen aus bleibt.
       */
      standard?: string;
      leer?: string;
      /** Aktiver Chip zeigt nur den Wert („Ohne Verlorene ד), spart auf dem Handy eine Zeile. */
      nurWert?: boolean;
    }
  | {
      kind: "period";
      label: string;
      /** Monats-Parameter (YYYY-MM) und Von/Bis-Parameter (YYYY-MM-DD) */
      monthKey: string;
      fromKey: string;
      toKey: string;
      months: FilterOption[];
    };

type Props = {
  fields: FilterField[];
  searchKey?: string;
  searchPlaceholder?: string;
  /** Parameter, die bei jeder Änderung wegfallen (z. B. Seite) */
  resetKeys?: string[];
  /** Ohne Suchfeld (nur Chips), z. B. Filter einer Karte */
  noSearch?: boolean;
  /**
   * Schmale Leiste (z. B. neben der Suche in den Chats): aktiver Chip zeigt nur den Wert („Kfz-Versicherung ד),
   * kürzt lange Werte und öffnet die Auswahl in voller Breite der nächsten Leiste mit `relative` (nicht am Chip),
   * damit sie am Rand nicht abgeschnitten wird.
   */
  kompakt?: boolean;
  children?: React.ReactNode;
};

export function FilterChips({ fields, searchKey = "q", searchPlaceholder = "Suchen", resetKeys = ["seite"], noSearch = false, kompakt = false, children }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(params.get(searchKey) ?? "");

  function apply(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const k of resetKeys) next.delete(k);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const s = next.toString();
    start(() => router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false }));
  }

  // Suche: kurz nach dem Tippen anwenden.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      if ((params.get(searchKey) ?? "") !== q.trim()) apply({ [searchKey]: q.trim() || null });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const activeKeys = fields.flatMap((f) => (f.kind === "select" ? [f.key] : [f.monthKey, f.fromKey, f.toKey]));
  // Ohne eigenes Suchfeld gehört die Suche der Seite (z. B. Chats): nicht mitzählen und nicht mit zurücksetzen.
  // Bei nur einem Filter ohne Suche reicht das „ד am Chip, kein zusätzliches „Alle zurücksetzen“.
  const resetKeysAll = noSearch ? activeKeys : [...activeKeys, searchKey];
  // Ein Chip, der per Parameter auf „aus“ steht (`leer`, z. B. Verlorene eingeblendet), zählt nicht als aktiver Filter
  const leerWert = (k: string) => {
    const f = fields.find((x) => x.kind === "select" && x.key === k);
    return f?.kind === "select" && f.standard ? f.leer : undefined;
  };
  const anyActive = !(noSearch && fields.length === 1) && resetKeysAll.some((k) => params.get(k) && params.get(k) !== leerWert(k));

  return (
    <div className={cn("flex flex-wrap items-center gap-2 transition-opacity", pending && "opacity-60")}>
      {/* Ab zwei Filtern auf dem Handy: Suche volle Breite, Filter darunter nebeneinander (Ole, 26.11.2026) */}
      <label className={cn("relative flex h-10 min-w-[220px] flex-1 items-center sm:h-9 sm:max-w-xs", fields.length > 1 && "basis-full sm:basis-auto", noSearch && "hidden")}>
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[color:var(--muted)]" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={searchPlaceholder}
          className="h-10 w-full rounded-full border border-[color:var(--border)] bg-white pl-9 pr-8 text-sm outline-none sm:h-9 transition focus:border-[color:var(--brand)]"
        />
        {q ? (
          <button type="button" aria-label="Suche leeren" onClick={() => setQ("")} className="absolute right-2.5 rounded-full text-[color:var(--muted)] before:absolute before:-inset-3 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)]">
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </label>
      {fields.map((f) =>
        f.kind === "select" ? (
          <SelectChip key={f.key} field={f} kompakt={kompakt} value={params.get(f.key)} onChange={(v) => apply({ [f.key]: v })} />
        ) : (
          <PeriodChip
            key={f.monthKey}
            field={f}
            month={params.get(f.monthKey)}
            from={params.get(f.fromKey)}
            to={params.get(f.toKey)}
            onChange={(m, from, to) => apply({ [f.monthKey]: m, [f.fromKey]: from, [f.toKey]: to })}
          />
        ),
      )}
      {anyActive ? (
        <button
          type="button"
          onClick={() => {
            setQ("");
            apply(Object.fromEntries(resetKeysAll.map((k) => [k, null])));
          }}
          className="h-9 px-2 text-sm font-medium text-[color:var(--muted)] hover:text-[color:var(--foreground)]"
        >
          Alle zurücksetzen
        </button>
      ) : null}
      {children ? <div className="ml-auto flex items-center gap-2">{children}</div> : null}
    </div>
  );
}

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

function Chip({
  label,
  valueLabel,
  open,
  onClick,
  onClear,
  kompakt = false,
}: {
  label: string;
  valueLabel: string | null;
  open: boolean;
  onClick: () => void;
  onClear: () => void;
  kompakt?: boolean;
}) {
  const active = !!valueLabel;
  return (
    <span
      className={cn(
        "inline-flex h-10 max-w-full items-center rounded-full border text-sm transition sm:h-9",
        active
          ? "border-[color:var(--brand)]/30 bg-[color:var(--brand-soft)] text-[color:var(--brand-dark,var(--brand))]"
          : "border-[color:var(--border)] bg-white text-[color:var(--foreground)] hover:border-[color:var(--border-strong)]",
        open && "ring-2 ring-[color:var(--brand)]/20",
      )}
    >
      <button
        type="button"
        onClick={onClick}
        data-haptic="selection"
        className="inline-flex h-full min-w-0 max-w-[260px] items-center gap-1.5 pl-3.5 pr-2"
        aria-expanded={open}
        aria-label={kompakt && active ? `${label}: ${valueLabel}` : undefined}
      >
        {kompakt && active ? null : (
          <span className={cn("shrink-0", active ? "text-[color:var(--brand-dark,var(--brand))]/70" : "text-[color:var(--muted)]")}>{label}{active ? ":" : ""}</span>
        )}
        {active ? <span className="truncate font-medium">{valueLabel}</span> : null}
        {!active ? <ChevronDown className="h-3.5 w-3.5 text-[color:var(--muted)]" /> : null}
      </button>
      {active ? (
        <button type="button" aria-label={`${label} entfernen`} onClick={onClear} className="mr-1.5 rounded-full p-1 hover:bg-white/60">
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </span>
  );
}

function Popover({ children, leisteBreit = false }: { children: React.ReactNode; leisteBreit?: boolean }) {
  return (
    <div className={cn(leisteBreit ? "inset-x-0" : "left-0 w-72 max-w-[calc(100vw-2rem)]", "absolute top-full z-30 mt-1.5 overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--border)] bg-white shadow-[var(--shadow-lg,0_10px_30px_rgba(15,23,42,.12))]")}>
      {children}
    </div>
  );
}

function OptionList({ options, value, onPick }: { options: FilterOption[]; value: string | null; onPick: (v: string) => void }) {
  const [term, setTerm] = useState("");
  const shown = term ? options.filter((o) => o.label.toLowerCase().includes(term.toLowerCase())) : options;
  return (
    <>
      {options.length > 8 ? (
        <div className="border-b border-[color:var(--border)] p-2">
          <input aria-label="Auswahl durchsuchen"
            autoFocus={autoFokus()}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Suchen"
            className="h-8 w-full rounded-[var(--radius-sm)] bg-[color:var(--surface-sunken,#f8fafc)] px-2.5 text-sm outline-none"
          />
        </div>
      ) : null}
      <ul className="max-h-72 overflow-y-auto py-1">
        {shown.map((o) => (
          <li key={o.value}>
            <button
              type="button"
              onClick={() => onPick(o.value)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[color:var(--surface-sunken,#f8fafc)]"
            >
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {o.hint ? <span className="text-xs text-[color:var(--muted)]">{o.hint}</span> : null}
              {o.value === value ? <Check className="h-4 w-4 text-[color:var(--brand)]" /> : null}
            </button>
          </li>
        ))}
        {shown.length === 0 ? <li className="px-3 py-2 text-sm text-[color:var(--muted)]">Nichts gefunden</li> : null}
      </ul>
    </>
  );
}

function SelectChip({
  field,
  value,
  onChange,
  kompakt = false,
}: {
  field: Extract<FilterField, { kind: "select" }>;
  value: string | null;
  onChange: (v: string | null) => void;
  kompakt?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  // Mit Standardwert gilt er ohne Parameter; `leer` heißt „Filter aus“
  const roh = value ?? field.standard ?? null;
  const wirksam = roh && roh !== field.leer ? roh : null;
  const opt = field.options.find((o) => o.value === wirksam);
  const current = wirksam ? (opt?.kurz ?? opt?.label ?? wirksam) : null;
  const aus = () => onChange(field.standard ? (field.leer ?? null) : null);
  return (
    <div ref={ref} className={cn("min-w-0 max-w-full", !kompakt && "relative")}>
      <Chip label={field.label} valueLabel={current} open={open} kompakt={kompakt || !!field.nurWert} onClick={() => setOpen((o) => !o)} onClear={aus} />
      {open ? (
        <Popover leisteBreit={kompakt}>
          <OptionList
            options={field.options}
            value={wirksam}
            onPick={(v) => {
              setOpen(false);
              if (v === wirksam) aus();
              else onChange(v === field.standard ? null : v);
            }}
          />
        </Popover>
      ) : null}
    </div>
  );
}

const ymd = (d: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(d);
const deDate = (s: string) => {
  const [y, m, d] = s.split("-");
  return `${d}.${m}.${y.slice(2)}`;
};

function PeriodChip({
  field,
  month,
  from,
  to,
  onChange,
}: {
  field: Extract<FilterField, { kind: "period" }>;
  month: string | null;
  from: string | null;
  to: string | null;
  onChange: (month: string | null, from: string | null, to: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState({ from: from ?? "", to: to ?? "" });
  const ref = useOutside(open, () => setOpen(false));
  const valueLabel = month
    ? (field.months.find((m) => m.value === month)?.label ?? month)
    : from || to
      ? `${from ? deDate(from) : "…"} bis ${to ? deDate(to) : "heute"}`
      : null;
  const daysBack = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() - n + 1);
    return ymd(d);
  };
  const presets: FilterOption[] = [
    { value: "d7", label: "Letzte 7 Tage" },
    { value: "d30", label: "Letzte 30 Tage" },
    { value: "d90", label: "Letzte 90 Tage" },
  ];
  return (
    <div ref={ref} className="relative">
      <Chip label={field.label} valueLabel={valueLabel} open={open} onClick={() => setOpen((o) => !o)} onClear={() => onChange(null, null, null)} />
      {open ? (
        <Popover>
          <OptionList
            options={[...presets, ...field.months]}
            value={month}
            onPick={(v) => {
              setOpen(false);
              if (v.startsWith("d")) onChange(null, daysBack(Number(v.slice(1))), null);
              else onChange(v, null, null);
            }}
          />
          <form
            className="flex items-end gap-2 border-t border-[color:var(--border)] p-3"
            onSubmit={(e) => {
              e.preventDefault();
              setOpen(false);
              onChange(null, custom.from || null, custom.to || null);
            }}
          >
            <label className="min-w-0 flex-1 text-xs text-[color:var(--muted)]">
              Von
              <input type="date" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className="mt-1 h-8 w-full rounded-[var(--radius-sm)] border border-[color:var(--border)] px-1.5 text-sm text-[color:var(--foreground)]" />
            </label>
            <label className="min-w-0 flex-1 text-xs text-[color:var(--muted)]">
              Bis
              <input type="date" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className="mt-1 h-8 w-full rounded-[var(--radius-sm)] border border-[color:var(--border)] px-1.5 text-sm text-[color:var(--foreground)]" />
            </label>
            <button className="h-8 rounded-[var(--radius-sm)] bg-[color:var(--brand)] px-3 text-sm font-semibold text-white">OK</button>
          </form>
        </Popover>
      ) : null}
    </div>
  );
}
