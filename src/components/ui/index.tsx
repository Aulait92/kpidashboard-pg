// Designsystem-Bausteine für den Kundenbereich. Regeln und Beispiele:
// docs/design-system.md. Neue Oberflächen bauen NUR aus diesen Teilen
// (keine Einzel-Klassen für Buttons/Karten/Chips), damit alles gleich wirkt.

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Leo, type LeoPose } from "@/components/leo";

// ─── Button ────────────────────────────────────────────────────────────
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md";

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] font-semibold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] focus-visible:ring-offset-2";
const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-[color:var(--brand)] text-white shadow-[var(--shadow-sm)] hover:bg-[color:var(--brand-dark)]",
  secondary:
    "border border-[color:var(--border)] bg-white text-[color:var(--foreground)] shadow-[var(--shadow-sm)] hover:border-[color:var(--border-strong)] hover:bg-[color:var(--surface-sunken)]",
  ghost: "text-[color:var(--muted)] hover:bg-[color:var(--surface-sunken)] hover:text-[color:var(--foreground)]",
  danger: "border border-rose-200 bg-white text-rose-700 hover:bg-rose-50",
};
const BUTTON_SIZES: Record<ButtonSize, string> = {
  // Handy: 40 px hohe Tippziele (Ole, 16.11.2026), ab sm wie bisher 32 px
  sm: "h-10 px-3 text-[13px] sm:h-8 sm:text-xs",
  md: "h-10 px-4 text-sm",
};

export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "sm", extra?: string) {
  return cn(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], extra);
}

export function Button({
  variant = "secondary",
  size = "sm",
  icon: Icon,
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
}) {
  return (
    <button className={buttonClass(variant, size, className)} data-tone={variant === "danger" ? "danger" : undefined} {...props}>
      {Icon ? <Icon className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} /> : null}
      {children}
    </button>
  );
}

export function ButtonLink({
  href,
  variant = "secondary",
  size = "sm",
  icon: Icon,
  external,
  className,
  children,
}: {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  external?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const inner = (
    <>
      {Icon ? <Icon className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} /> : null}
      {children}
    </>
  );
  if (external || href.startsWith("tel:") || href.startsWith("http") || href.startsWith("mailto:")) {
    return (
      <a
        href={href}
        className={buttonClass(variant, size, className)}
        {...(href.startsWith("http") || external ? { target: "_blank", rel: "noreferrer" } : {})}
      >
        {inner}
      </a>
    );
  }
  return (
    <Link href={href} className={buttonClass(variant, size, className)}>
      {inner}
    </Link>
  );
}

// ─── Eingabefeld ───────────────────────────────────────────────────────
/**
 * Klassen für Eingabefelder (UX-Paket 1, 19.12.2026): am Handy 44 px hoch und 16 px Schrift (sonst zoomt das iPhone
 * beim Antippen), ab sm 40 px und 14 px. Dazu immer <label> oder aria-label.
 */
export const INPUT_CLASS =
  "h-11 w-full min-w-0 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 text-base outline-none transition focus:border-[color:var(--brand)] focus:ring-2 focus:ring-[color:var(--brand)]/20 sm:h-10 sm:text-sm";

export function inputClass(extra?: string) {
  return cn(INPUT_CLASS, extra);
}

// ─── Card ──────────────────────────────────────────────────────────────
export function Card({
  id,
  className,
  children,
  tone = "default",
  menus = false,
}: {
  /** Sprungmarke (z. B. /buyer/postfach#vorlagen) */
  id?: string;
  className?: string;
  children: React.ReactNode;
  tone?: "default" | "attention";
  /** true, wenn die Karte Aufklapp-Menüs enthält (sonst würden sie abgeschnitten). */
  menus?: boolean;
}) {
  return (
    <section
      id={id}
      className={cn(
        menus ? "" : "overflow-hidden",
        id && "scroll-mt-20",
        "rounded-[var(--radius-lg)] border bg-[color:var(--surface)] shadow-[var(--shadow-md)]",
        tone === "attention" ? "border-amber-200" : "border-[color:var(--border)]",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function CardHeader({
  title,
  count,
  icon: Icon,
  hint,
  actions,
}: {
  title: string;
  count?: number;
  icon?: LucideIcon;
  hint?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[color:var(--border)] px-5 py-3.5">
      <div className="flex min-w-0 items-center gap-2.5">
        {Icon ? <Icon className="h-4 w-4 shrink-0 text-[color:var(--muted)]" /> : null}
        <h2 className="truncate text-[15px] font-semibold tracking-tight">
          {title}
          {count != null ? <span className="ml-1.5 font-normal text-[color:var(--muted)]">{count}</span> : null}
        </h2>
      </div>
      {actions ?? (hint ? <span className="hidden text-xs text-[color:var(--muted)] sm:inline">{hint}</span> : null)}
    </div>
  );
}

// ─── Badge ─────────────────────────────────────────────────────────────
type BadgeTone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";
const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: "bg-zinc-100 text-zinc-700 ring-zinc-200",
  brand: "bg-blue-50 text-blue-700 ring-blue-200",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warning: "bg-amber-50 text-amber-800 ring-amber-200",
  danger: "bg-rose-50 text-rose-700 ring-rose-200",
  info: "bg-sky-50 text-sky-700 ring-sky-200",
};

export function Badge({
  tone = "neutral",
  className,
  icon: Icon,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  icon?: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        className ?? BADGE_TONES[tone],
      )}
    >
      {Icon ? <Icon className="h-3 w-3" /> : null}
      {children}
    </span>
  );
}

// ─── EmptyState / Skeleton ─────────────────────────────────────────────
export function EmptyState({
  icon: Icon,
  leo,
  title,
  text,
  action,
}: {
  icon?: LucideIcon;
  /** Maskottchen Leo statt des Symbols (nur Vermittlerbereich, components/leo.tsx), z. B. „ruhig“ */
  leo?: LeoPose;
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-6 text-center", leo ? "py-6" : "py-10")} data-leer>
      {leo ? (
        <Leo pose={leo} size={110} wippen />
      ) : Icon ? (
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[color:var(--surface-sunken)] text-[color:var(--muted)]">
          <Icon className="h-5 w-5" />
        </span>
      ) : null}
      <div className="text-sm font-semibold text-[color:var(--foreground)]">{title}</div>
      {text ? <p className="max-w-sm text-xs text-[color:var(--muted)]">{text}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("ui-skeleton rounded-[var(--radius-sm)]", className)} />;
}

/** Platzhalter, solange eine Seite lädt (Suspense-Fallback). */
export function PageSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}
