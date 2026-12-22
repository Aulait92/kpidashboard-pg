import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { LeadDetailBody } from "@/components/lead-detail-body";
import { getBuyerContext } from "@/lib/buyer-context";
import { PolicenFreischaltungKarte } from "@/components/policen-freischaltung-karte";
import { zurueckHref } from "@/lib/kontakt-zurueck";

// Neue Oberfläche: Kontakt als ganze Seite (Liste verschwindet), zurück zu
// „Kontakte“ in der Darstellung, aus der man kam (führt zur Standardansicht „Zu erledigen“, Ole 19.11.2026).
export const dynamic = "force-dynamic";
export const metadata = { title: "Kontakt | performancegrowth" };

export default async function KontaktPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ von?: string; m?: string; zurueck?: string }>;
}) {
  const session = await getBuyerContext();
  if (!session) redirect("/login");
  const { id } = await params;
  const { von, m, zurueck } = await searchParams;
  // Aus dem Team-Überblick (Inhaber): zurück zur aufgeklappten Person
  const team = von === "team" && session.teamRole === "owner";
  const mitglied = m && /^[\w-]{1,64}$/.test(m) ? m : null;
  // Liste/Pipeline: mit Suche, Filter, Zeitraum und Phase, aus der man kam (lib/kontakt-zurueck.ts)
  const backHref = team
    ? `/buyer/team${mitglied ? `?m=${mitglied}#m-${mitglied}` : ""}`
    : zurueckHref(zurueck, von === "pipeline" ? "/buyer/kontakte?modus=pipeline" : "/buyer/kontakte");

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
      <Link
        href={backHref}
        className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-base font-medium text-[color:var(--brand)] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        {team ? "Team" : von === "pipeline" ? "Pipeline" : "Kontakte"}
      </Link>
      {/* Erste Kranken-/BU-/Lebens-Police ohne Freigabe (Ole, 22.12.2026), nur Inhaber */}
      <PolicenFreischaltungKarte ctx={session} ort="karte" leadId={id} className="mb-4" />
      <LeadDetailBody leadId={id} team={session} newUi />
    </main>
  );
}
