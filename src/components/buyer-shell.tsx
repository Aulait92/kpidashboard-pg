"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Settings,
  BarChart3,
  Gift,
  ChevronDown,
  Columns3,
  ListChecks,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageCircle,
  MessageSquareText,
  MessageSquareHeart,
  Plane,
  ShoppingCart,
  Sun,
  TrendingUp,
  Users,
  PlayCircle,
} from "lucide-react";
import { ToastProvider, useToast } from "@/components/ui/toast";
import { PushHint, PushMenuItem } from "@/components/push-prompt";
import { AppPushFrage } from "@/components/app-push-frage";
import { HilfeChat } from "@/components/hilfe-chat";
import { BuyerSearch, BuyerSearchButton } from "@/components/buyer-search";
import { AbsenceControl, dayShort, type ShellAbsence } from "@/components/absence-sheet";
import { normalizePath, sendUsage } from "@/lib/usage-client";
import { cn } from "@/lib/utils";
import { EMPFEHLUNG_MODULE_AVAILABLE, showNewBadge } from "@/lib/empfehlung/shared";
import { NotReachedOfferHost } from "@/components/next-step";
import { AbschlussNachherHost } from "@/components/abschluss-nachher";
import { BeratungsdokuFrageHost } from "@/components/beratungsdoku-frage";
import { ZurueckLink } from "@/components/zurueck-link";
import { demoPfadAlsBuyer } from "@/lib/app-demo/weiche";
import { autoFokus } from "@/lib/autofokus";

// App-Shell des Kundenbereichs: eine Kopfzeile mit Navigation und Profil-
// menü (Desktop), unten eine Tab-Leiste (Handy). Alle Seiten teilen sich
// Breite und Abstände — die Seiten selbst liefern nur noch Inhalt.

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  match: (p: string) => boolean;
  badge?: number;
  /** Wort am Zähler, z. B. „neu“ (Usability-Check 18.11.2026: roter Zähler ohne Erklärung) */
  badgeLabel?: string;
};

export function BuyerShell({
  hilfeGruss = "Hallo!",
  displayName,
  showChats,
  chatBadge,
  setupOpen = 0,
  teamRole = "owner",
  hasTeam = false,
  showOrders = false,
  showBestand = false,
  empfehlungReady = null,
  newUi = false,
  absence = null,
  updatesUnread = 0,
  noStepBadge = 0,
  demo = false,
  hinweisOffen = false,
  children,
}: {
  /** Öffentliche App-Demo (/app-demo): ohne Suche, KI-Hilfe, Profilmenü, Push und Nutzungsmessung. */
  demo?: boolean;
  /** Über der Seite steht schon ein Hinweis (components/datennutzung-banner.tsx): dann kein Hinweis auf Mitteilungen dazu. */
  hinweisOffen?: boolean;
  /** Neue Leads, die auf den Vermittler warten (Zähler „N neu“ an „Kontakte“ bzw. „Leads“, lib/neue-leads.ts). */
  noStepBadge?: number;
  /** Ungelesene Neuigkeiten des Logins (Profilmenü). */
  updatesUnread?: number;
  /** Neue Oberfläche (Vertreter-A), pro Kunde im Admin einschaltbar. */
  newUi?: boolean;
  /** „Ich bin abwesend“ (null in der Admin-Vorschau). */
  absence?: ShellAbsence | null;
  /** Modul Bestandskunden-Kampagnen freigeschaltet. */
  showBestand?: boolean;
  /** Modul Empfehlungen aktiv (auch Testphase): Kunden in „Heute fragen“; null = Modul aus, kein Menüeintrag. */
  empfehlungReady?: number | null;
  /** Pay-per-Lead-Käufer: Reiter „Bestellen“. */
  showOrders?: boolean;
  /** Mehrere Logins → „Mein Kalender" im Profilmenü. */
  hasTeam?: boolean;
  displayName: string;
  /** Begrüßung in der KI-Hilfe (lib/hilfe-gruss), nie Firmenname */
  hilfeGruss?: string;
  /** owner = Inhaber (Konto, Team), advisor = Berater (nur eigene Leads). */
  teamRole?: "owner" | "advisor";
  showChats: boolean;
  chatBadge: number;
  /** Offene Einrichtungsschritte (Onboarding) – 0 = Reiter ausblenden. */
  setupOpen?: number;
  children: React.ReactNode;
}) {
  const pathname = demoPfadAlsBuyer(usePathname() ?? "/buyer");
  // Seitenaufrufe zählen (Nutzungsmessung, pseudonym). Nicht in der Demo.
  useEffect(() => {
    if (!demo) void sendUsage({ type: "page", name: normalizePath(pathname) });
  }, [pathname, demo]);
  if (newUi || demo) {
    return (
      <BuyerShellA
        demo={demo}
        pathname={pathname}
        displayName={displayName}
        hilfeGruss={hilfeGruss}
        showChats={showChats}
        chatBadge={chatBadge}
        setupOpen={setupOpen}
        teamRole={teamRole}
        hasTeam={hasTeam}
        absence={absence}
        updatesUnread={updatesUnread}
        noStepBadge={noStepBadge}
        empfehlungReady={empfehlungReady}
        hinweisOffen={hinweisOffen}
      >
        {children}
      </BuyerShellA>
    );
  }
  // „Heute“ ist für alle Kunden die Startseite (Aufgabenliste); Zahlen haben einen eigenen
  // Reiter, Chats nur mit WhatsApp. Bestandskunden liegen im Profilmenü (Ole, 13.11.2026).
  const items: NavItem[] = [
    { href: "/buyer", label: "Heute", icon: Sun, match: (p) => p === "/buyer" },
    { href: "/buyer/leads", label: "Leads", icon: Users, match: (p) => p.startsWith("/buyer/leads"), badge: noStepBadge, badgeLabel: "neu" },
    { href: "/buyer/kanban", label: "Pipeline", icon: Columns3, match: (p) => p.startsWith("/buyer/kanban") },
    ...(showChats
      ? [{ href: "/buyer/chats", label: "Nachrichten", icon: MessageCircle, match: (p: string) => p.startsWith("/buyer/chats"), badge: chatBadge }]
      : []),
    ...(teamRole === "advisor"
      ? []
      : [{ href: "/buyer/zahlen", label: "Zahlen", icon: BarChart3, match: (p: string) => p.startsWith("/buyer/zahlen") }]),
  ];
  if (showOrders) {
    items.push({ href: "/buyer/bestellen", label: "Bestellen", icon: ShoppingCart, match: (p) => p.startsWith("/buyer/bestellen") });
  }
  if (setupOpen > 0) {
    items.unshift({
      href: "/buyer/einrichtung",
      label: "Einrichtung",
      icon: ListChecks,
      match: (p) => p.startsWith("/buyer/einrichtung"),
      badge: setupOpen,
    });
  }

  return (
    <ToastProvider maskottchen>
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-[color:var(--border)] bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8">
          <Link href="/buyer" onClick={zurStartseite} className="flex shrink-0 items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[color:var(--brand)] text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] focus-visible:ring-offset-2">
              <TrendingUp className="h-3.5 w-3.5" strokeWidth={2.75} />
            </span>
            <span className="hidden text-[15px] font-semibold tracking-tight sm:inline">
              performance<span className="text-[color:var(--brand)]">growth</span>
            </span>
          </Link>

          <nav className="hidden h-full items-stretch gap-1 md:flex">
            {items.map((it) => {
              const active = it.match(pathname);
              return (
                <Link
                  key={it.href}
                  href={it.href}
                  className={cn(
                    "relative inline-flex items-center gap-2 px-3 text-sm font-medium transition",
                    active
                      ? "text-[color:var(--foreground)] after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[color:var(--brand)]"
                      : "text-[color:var(--muted)] hover:text-[color:var(--foreground)]",
                  )}
                >
                  {it.label}
                  {it.badge ? <Badge n={it.badge} label={it.badgeLabel} /> : null}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <BuyerSearchButton variant="field" className="hidden w-52 lg:flex" />
            <BuyerSearchButton variant="icon" className="lg:hidden" />
            <HilfeChat greeting={hilfeGruss} owner={teamRole === "owner"} />
            <ProfileMenu name={displayName} owner={teamRole === "owner"} hasTeam={hasTeam} absence={absence} updatesUnread={updatesUnread} showBestand={showBestand} empfehlungReady={empfehlungReady} />
          </div>
        </div>
      </header>

      <div className="flex-1 pb-20 md:pb-0">
        {absence ? <AbsenceControl data={absence} /> : null}
        {/* Einrichtung hat dafür einen eigenen Schritt („App aufs Handy“), dort kein zweiter Hinweis */}
        {pathname.startsWith("/buyer/einrichtung") || hinweisOffen ? null : <PushHint />}
        {/* In der iPhone-App: eigener Hinweis vor der iOS-Abfrage für Mitteilungen */}
        <AppPushFrage />
        {children}
      </div>
      <BuyerSearch storageKey={displayName} />

      {/* Handy: Tab-Leiste unten wie in einer nativen App */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[color:var(--border)] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <ul className="mx-auto flex max-w-md">
          {items.map((it) => {
            const active = it.match(pathname);
            const Icon = it.icon;
            return (
              <li key={it.href} className="flex-1">
                <Link
                  href={it.href}
                  data-haptic="selection"
                  className={cn(
                    "flex flex-col items-center gap-0.5 py-2 text-xs font-medium",
                    active ? "text-[color:var(--brand)]" : "text-[color:var(--muted)]",
                  )}
                >
                  <span className="relative">
                    <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} />
                    {it.badge ? (
                      <span className="absolute -right-2.5 -top-1.5">
                        <Badge n={it.badge} label={it.badgeLabel} />
                      </span>
                    ) : null}
                  </span>
                  {it.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
    <NotReachedOfferHost />
    <AbschlussNachherHost />
    <BeratungsdokuFrageHost />
    </ToastProvider>
  );
}

/**
 * Logo oben links (Ole, 18.11.2026): immer zur Startseite „Heute“. Ist sie schon offen (ohne geöffneten Kontakt), nach
 * oben scrollen statt nichts zu tun.
 */
function zurStartseite(e: React.MouseEvent<HTMLAnchorElement>) {
  if (typeof window === "undefined") return;
  if (window.location.pathname === "/buyer" && !window.location.search) {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function Badge({ n, label }: { n: number; label?: string }) {
  const zahl = n > 99 ? "99+" : String(n);
  return (
    <span
      className="inline-flex h-5 min-w-5 items-center justify-center whitespace-nowrap rounded-full bg-rose-600 px-1.5 text-xs font-bold leading-none text-white"
      {...(label ? { "aria-label": `${zahl} ${label}`, "data-badge-label": label } : {})}
    >
      {label ? `${zahl} ${label}` : zahl}
    </span>
  );
}

function ProfileMenu({
  name,
  owner,
  newUi = false,
  setupOpen = 0,
  variant = "header",
  absence = null,
  updatesUnread = 0,
  empfehlungReady = null,
}: {
  /** Modul Bestandskunden freigeschaltet: Link im Menü */
  showBestand?: boolean;
  /** Modul Empfehlungen aktiv: Eintrag „Empfehlungen“ mit Zahl der Kunden in „Heute fragen“ */
  empfehlungReady?: number | null;
  absence?: ShellAbsence | null;
  updatesUnread?: number;
  name: string;
  owner: boolean;
  hasTeam: boolean;
  /** Neue Oberfläche: Einrichtung, Hilfe und Kalender im Menü. */
  newUi?: boolean;
  setupOpen?: number;
  /** sidebar = unten in der Seitenleiste (Menü öffnet nach oben). */
  variant?: "header" | "sidebar";
}) {
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div ref={ref} className="relative">
      {variant === "sidebar" ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center gap-3 rounded-[var(--radius-md)] px-2 py-2 text-left transition hover:bg-[color:var(--surface-sunken)]"
        >
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--brand-soft)] text-xs font-bold text-[color:var(--brand-dark)]">
            {initials}
            {updatesUnread > 0 ? <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[color:var(--brand)] ring-2 ring-white" aria-label="Neuigkeiten" /> : null}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{name}</span>
            <span className="block text-xs text-[color:var(--muted)]">Profil &amp; Einstellungen</span>
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="Profil und Einstellungen"
          aria-expanded={open}
          className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-sm transition hover:bg-[color:var(--background)]"
        >
          <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[color:var(--brand-soft)] text-xs font-bold text-[color:var(--brand-dark)]">
            {initials}
            {updatesUnread > 0 ? <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[color:var(--brand)] ring-2 ring-white" aria-label="Neuigkeiten" /> : null}
          </span>
          <span className="hidden font-medium sm:inline">{name}</span>
          <ChevronDown className="h-4 w-4 text-[color:var(--muted)]" />
        </button>
      )}
      {open ? (
        <div
          className={cn(
            "absolute z-40 overflow-hidden rounded-xl border border-[color:var(--border)] bg-white py-1 shadow-lg",
            newUi ? "w-72 text-base [&_a]:min-h-11 [&_button]:min-h-11" : "w-60 text-sm",
            variant === "sidebar" ? "bottom-full left-0 mb-2" : "right-0 top-full mt-2",
          )}
        >
          <div className="border-b border-[color:var(--border)] px-3 py-2">
            <div className="font-semibold">{name}</div>
            <div className="text-xs text-[color:var(--muted)]">{owner ? (newUi ? "Inhaber-Zugang" : "Ihr CRM") : "Berater-Zugang"}</div>
          </div>
          {owner && setupOpen > 0 ? (
            <Link
              href="/buyer/einrichtung"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[color:var(--background)]"
            >
              <ListChecks className="h-4 w-4" /> Einrichtung
              <span className="ml-auto">
                <Badge n={setupOpen} />
              </span>
            </Link>
          ) : null}
          {/* UX Runde 4: Einstellungen oben, weil am häufigsten gesucht */}
          <Link
            href="/buyer/einstellungen"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[color:var(--background)]"
            data-menu-einstellungen
          >
            <Settings className="h-4 w-4" /> Einstellungen
            {owner && EMPFEHLUNG_MODULE_AVAILABLE && showNewBadge() ? (
              <span className="ml-auto rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800" title="Neu: Zusatzmodul Empfehlungen & Bewertungen">
                Neu
              </span>
            ) : null}
          </Link>
          <PushMenuItem />
          {absence ? (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                window.dispatchEvent(new Event("pg-absence-open"));
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[color:var(--background)]"
            >
              <Plane className="h-4 w-4" />
              {absence.current ? (
                <span>
                  Abwesenheit ändern
                  <span className="block text-xs text-[color:var(--muted)]">
                    {absence.current.active ? `bis ${dayShort(absence.current.to)}` : `ab ${dayShort(absence.current.from)}`}
                  </span>
                </span>
              ) : (
                "Ich bin abwesend"
              )}
            </button>
          ) : null}
          {/* „Hilfe“ nicht auch hier: steht schon in der Seitenleiste bzw. am Handy oben (16.11.2026) */}
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setFeedback(true);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[color:var(--background)]"
          >
            <MessageSquareText className="h-4 w-4" /> Etwas unklar? Feedback
          </button>
          {newUi ? (
            <Link
              href="/buyer/einfuehrung"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[color:var(--background)]"
              data-menu-einfuehrung
            >
              <PlayCircle className="h-4 w-4" /> Einführung ansehen
            </Link>
          ) : null}
          <Link
            href="/buyer/neuigkeiten"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[color:var(--background)]"
          >
            <Megaphone className="h-4 w-4" /> Neuigkeiten
            {updatesUnread > 0 ? <span className="ml-auto h-2 w-2 rounded-full bg-[color:var(--brand)]" aria-label="Ungelesene Neuigkeiten" /> : null}
          </Link>
          {/* Zusatzmodul Empfehlungen & Bewertungen (Paket 2, 19.11.2026): nur bei aktivem Modul bzw. Testphase */}
          {owner && empfehlungReady != null ? (
            <Link
              href="/buyer/empfehlungen"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[color:var(--background)]"
              data-menu-empfehlungen
            >
              <MessageSquareHeart className="h-4 w-4" /> Empfehlungen
              {empfehlungReady > 0 ? (
                <span className="ml-auto rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800" title="Kunden bereit für eine Empfehlung">
                  {empfehlungReady} bereit
                </span>
              ) : null}
            </Link>
          ) : null}
          {/* Kollegen-Empfehlungen (UX-Runde 19.11.2026): bisher nur über Einstellungen erreichbar */}
          {owner ? (
            <Link
              href="/buyer/empfehlen"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[color:var(--background)]"
              data-menu-empfehlen
            >
              <Gift className="h-4 w-4" /> Kollegen empfehlen
            </Link>
          ) : null}
          <form action="/api/auth/logout" method="post" className="border-t border-[color:var(--border)]">
            <button
              type="submit"
              className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[color:var(--background)]"
            >
              <LogOut className="h-4 w-4" /> Abmelden
            </button>
          </form>
          <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-[color:var(--border)] px-3 py-2 text-xs text-[color:var(--muted)] [&_a]:!min-h-0">
            <a href="https://performancegrowth.de/impressum" target="_blank" rel="noopener noreferrer" className="hover:underline">Impressum</a>
            <a href="https://performancegrowth.de/datenschutz" target="_blank" rel="noopener noreferrer" className="hover:underline">Datenschutz</a>
            <a href="/sicherheit" target="_blank" rel="noopener" className="hover:underline">Sicherheit</a>
          </div>
        </div>
      ) : null}
      {feedback ? <FeedbackDialog onClose={() => setFeedback(false)} /> : null}
    </div>
  );
}

/**
 * Neue Oberfläche (Vertreter-A): vier Bereiche – Heute, Kontakte, Nachrichten,
 * Wachstum. Am Rechner eine Seitenleiste links, auf dem Handy Tabs unten.
 */
function BuyerShellA({
  demo,
  pathname,
  displayName,
  hilfeGruss,
  showChats,
  chatBadge,
  setupOpen,
  teamRole,
  hasTeam,
  absence,
  updatesUnread,
  noStepBadge,
  empfehlungReady = null,
  hinweisOffen = false,
  children,
}: {
  hinweisOffen?: boolean;
  absence: ShellAbsence | null;
  updatesUnread: number;
  noStepBadge: number;
  empfehlungReady?: number | null;
  pathname: string;
  displayName: string;
  hilfeGruss: string;
  showChats: boolean;
  chatBadge: number;
  setupOpen: number;
  teamRole: "owner" | "advisor";
  hasTeam: boolean;
  children: React.ReactNode;
  demo: boolean;
}) {
  const owner = teamRole === "owner";
  const items: NavItem[] = [
    { href: "/buyer", label: "Heute", icon: Sun, match: (p: string) => p === "/buyer" },
    { href: "/buyer/kontakte", label: "Kontakte", icon: Users, match: (p: string) => /^\/buyer\/(kontakte|leads|kanban)/.test(p), badge: noStepBadge, badgeLabel: "neu" },
    ...(showChats
      ? [{ href: "/buyer/chats", label: "Nachrichten", icon: MessageCircle, match: (p: string) => p.startsWith("/buyer/chats"), badge: chatBadge }]
      : []),
    ...(owner
      ? [{ href: "/buyer/wachstum", label: "Wachstum", icon: TrendingUp, match: (p: string) => /^\/buyer\/(wachstum|zahlen|bestellen|bestand|empfehlungen)/.test(p) }]
      : []),
  ];

  return (
    <ToastProvider maskottchen>
      <div className="min-h-dvh md:pl-60">
        {/* Rechner: Seitenleiste */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-[color:var(--border)] bg-white px-3 pb-3 pt-5 md:flex">
          <Link href="/buyer" onClick={zurStartseite} className="mb-5 flex items-center gap-2 px-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[color:var(--brand)] text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] focus-visible:ring-offset-2">
              <TrendingUp className="h-3.5 w-3.5" strokeWidth={2.75} />
            </span>
            <span className="text-[15px] font-semibold tracking-tight">
              performance<span className="text-[color:var(--brand)]">growth</span>
            </span>
          </Link>
          {demo ? null : <BuyerSearchButton variant="field" className="mb-4" />}
          <nav className="space-y-1" aria-label="Bereiche">
            {items.map((it) => {
              const active = it.match(pathname);
              const Icon = it.icon;
              return (
                <Link
                  key={it.href}
                  href={it.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center gap-3 rounded-[var(--radius-md)] px-3 text-[15px] font-medium transition",
                    active ? "bg-[color:var(--brand-soft)] text-[color:var(--brand-dark)]" : "text-[color:var(--foreground)] hover:bg-[color:var(--surface-sunken)]",
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.4 : 1.9} />
                  {it.label}
                  {it.badge ? (
                    <span className="ml-auto">
                      <Badge n={it.badge} label={it.badgeLabel} />
                    </span>
                  ) : null}
                </Link>
              );
            })}
            {owner && setupOpen > 0 && !demo ? (
              <Link
                href="/buyer/einrichtung"
                className={cn(
                  "flex h-11 items-center gap-3 rounded-[var(--radius-md)] px-3 text-[15px] font-medium transition",
                  pathname.startsWith("/buyer/einrichtung") ? "bg-[color:var(--brand-soft)] text-[color:var(--brand-dark)]" : "text-[color:var(--foreground)] hover:bg-[color:var(--surface-sunken)]",
                )}
              >
                <ListChecks className="h-[18px] w-[18px]" /> Einrichtung
                <span className="ml-auto">
                  <Badge n={setupOpen} />
                </span>
              </Link>
            ) : null}
          </nav>
          {demo ? (
            <div className="mt-auto border-t border-[color:var(--border)] px-3 pt-3 text-sm text-[color:var(--muted)]">{displayName}</div>
          ) : (
            <div className="mt-auto space-y-2 border-t border-[color:var(--border)] pt-3">
              {/* Benachrichtigungen in der Seitenleiste statt oben über der Seite (Ole, 20.12.2026) */}
              {hinweisOffen || pathname.startsWith("/buyer/einrichtung") ? null : <PushHint variant="sidebar" />}
              <HilfeChat greeting={hilfeGruss} owner={owner} variant="nav" />
              <ProfileMenu name={displayName} owner={owner} hasTeam={hasTeam} newUi setupOpen={setupOpen} variant="sidebar" absence={absence} updatesUnread={updatesUnread} empfehlungReady={empfehlungReady} />
            </div>
          )}
        </aside>

        {/* Handy: schmale Kopfzeile */}
        <header className="sticky top-0 z-30 border-b border-[color:var(--border)] bg-white/90 backdrop-blur md:hidden">
          <div className="flex h-14 items-center gap-2 px-4">
            <Link href="/buyer" onClick={zurStartseite} aria-label="Heute" className="-m-1.5 flex items-center gap-2 p-1.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[color:var(--brand)] text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] focus-visible:ring-offset-2">
                <TrendingUp className="h-3.5 w-3.5" strokeWidth={2.75} />
              </span>
            </Link>
            {demo ? (
              <span className="ml-auto text-sm text-[color:var(--muted)]">{displayName}</span>
            ) : (
              <div className="ml-auto flex items-center gap-2">
                <BuyerSearchButton variant="icon" />
                <HilfeChat greeting={hilfeGruss} owner={owner} />
                <ProfileMenu name={displayName} owner={owner} hasTeam={hasTeam} newUi setupOpen={setupOpen} absence={absence} updatesUnread={updatesUnread} empfehlungReady={empfehlungReady} />
              </div>
            )}
          </div>
        </header>

        <div className="pb-20 md:pb-0">
          {absence ? <AbsenceControl data={absence} /> : null}
          {/* Oben nur noch am Handy (dort gibt es keine Seitenleiste) */}
          {demo || hinweisOffen || pathname.startsWith("/buyer/einrichtung") ? null : (
            <div className="md:hidden">
              <PushHint />
            </div>
          )}
          {demo ? null : <AppPushFrage />}
          {children}
        </div>
        {demo ? null : <BuyerSearch storageKey={displayName} />}

        {/* Handy: vier Bereiche unten */}
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[color:var(--border)] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Bereiche">
          <ul className="mx-auto flex max-w-md">
            {items.map((it) => {
              const active = it.match(pathname);
              const Icon = it.icon;
              return (
                <li key={it.href} className="flex-1">
                  <Link
                    href={it.href}
                    data-haptic="selection"
                    aria-current={active ? "page" : undefined}
                    className={cn("flex flex-col items-center gap-0.5 py-2 text-xs font-medium", active ? "text-[color:var(--brand)]" : "text-[color:var(--muted)]")}
                  >
                    <span className="relative">
                      <Icon className="h-6 w-6" strokeWidth={active ? 2.4 : 1.9} />
                      {it.badge ? (
                        <span className={cn("absolute -top-1.5", it.badgeLabel ? "left-3.5" : "-right-2.5")}>
                          <Badge n={it.badge} label={it.badgeLabel} />
                        </span>
                      ) : null}
                    </span>
                    {it.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
      <NotReachedOfferHost />
      <AbschlussNachherHost />
      <BeratungsdokuFrageHost />
    </ToastProvider>
  );
}

/** „Etwas unklar?" – ein Satz genügt, die aktuelle Seite wird mitgeschickt. */
function FeedbackDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  // Per Portal an <body>: Die Kopfleiste hat backdrop-blur, das „fixed“ sonst an die Kopfleiste bindet.
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 sm:items-center" onClick={onClose}>
      <div
        className="ui-fade-in w-full max-w-md rounded-[var(--radius-lg)] bg-white p-5 shadow-[var(--shadow-lg)]"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-base font-semibold">Etwas unklar oder umständlich?</h2>
        <p className="mt-1 text-sm text-[color:var(--muted)]">
          Schreiben Sie uns kurz, was Sie gesucht oder erwartet haben. Wir verbessern die App laufend.
        </p>
        <textarea aria-label="Ihre Rückmeldung"
          autoFocus={autoFokus()}
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="z. B. „Ich finde nicht, wo ich einen Termin verschiebe.“"
          className="mt-3 w-full resize-none rounded-[var(--radius-sm)] border border-[color:var(--border)] px-3 py-2 text-sm focus:border-[color:var(--brand)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand)]/15"
        />
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-10 rounded-[var(--radius-sm)] px-4 text-sm text-[color:var(--muted)] hover:bg-[color:var(--surface-sunken)]">
            Abbrechen
          </button>
          <button
            type="button"
            disabled={!text.trim() || sending}
            onClick={async () => {
              setSending(true);
              const ok = await sendUsage({ type: "feedback", text });
              setSending(false);
              onClose();
              toast.show(ok ? { message: "Danke! Wir schauen uns das an." } : { message: "Senden hat nicht geklappt.", tone: "error" });
            }}
            className="h-10 rounded-[var(--radius-sm)] bg-[color:var(--brand)] px-4 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] focus-visible:ring-offset-2"
          >
            Senden
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Schlanker Seitenkopf: Titel, Untertitel, Aktionen rechts. */
export function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  /** Unterseiten ohne Platz in der unteren Navigation: einheitliches „Zurück“ oben links (Ole, 16.11.2026).
   *  Kam man aus der App, geht es per Browser-Zurück dorthin, sonst auf diese Elternseite. */
  back?: string;
}) {
  return (
    <>
    {back ? (
      <div className="-mt-3 -ml-1 sm:-mt-2">
        <ZurueckLink href={back} back>
          Zurück
        </ZurueckLink>
      </div>
    ) : null}
    {/* Umbruch (Ole, 24.11.2026, Produktfilter): passen die Filter nicht neben den Titel (Handy), rutschen sie darunter */}
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6 sm:items-end">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle ? (
          <p className="mt-1 hidden text-sm text-[color:var(--muted)] sm:block">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
    </>
  );
}
