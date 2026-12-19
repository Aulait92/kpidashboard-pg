import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonClass } from "@/components/ui";

// „Nicht gefunden“ im Kundenbereich (UX-Paket 2, 19.12.2026): Berater, die einen Kontakt oder Termin einer anderen
// Person öffnen, sahen „Der Link ist abgelaufen oder unvollständig“ ohne Navigation. Jetzt mit Menü und passendem Satz.
export default function BuyerNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center px-4 py-16 text-center" data-buyer-not-found>
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[color:var(--surface-sunken)] text-[color:var(--muted)]">
        <SearchX className="h-6 w-6" />
      </span>
      <h1 className="mt-4 text-xl font-semibold tracking-tight">Diese Seite können Sie nicht öffnen</h1>
      <p className="mt-2 text-[15px] text-[color:var(--muted)]">Der Kontakt ist einer anderen Person im Team zugeteilt oder wurde gelöscht.</p>
      <div className="mt-6 flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:justify-center">
        <Link href="/buyer" className={buttonClass("primary", "md")}>
          Zu Heute
        </Link>
        <Link href="/buyer/kontakte" className={buttonClass("secondary", "md")}>
          Zu den Kontakten
        </Link>
      </div>
    </main>
  );
}
