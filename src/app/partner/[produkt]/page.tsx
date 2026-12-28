import { notFound } from "next/navigation";
import { ladePartnerProdukt } from "@/lib/funnel/partner";
import { funnelDatenschutzEmail } from "@/lib/funnel/einstellungen";

// Öffentliche Partnerliste je Pay-per-Lead-Produkt (Ole, 11.12.2026): Instant Forms verteilen an mehrere Vermittler,
// die Einwilligung verweist hierher (Auflage L2 wie beim PKV-Funnel, docs/recht/pkv-funnel.md). Automatisch aus den
// aktiven Bezügen des Produkts, ohne Testkunden und ruhende Konten. Nur freigegebene Produkte (keine Kundenliste beliebiger
// Produkte). Sie-Form wie die Instant Forms, keine Gedankenstriche.
export const dynamic = "force-dynamic";
export const metadata = { title: "Partnerliste", robots: { index: false, follow: false } };

const PARTNER_PRODUKTE: Record<string, { produkt: string; bezeichnung: string }> = {
  privatschutz: { produkt: "Privatschutz", bezeichnung: "Privatschutz (Haftpflicht, Hausrat, Rechtsschutz)" },
  // Katze (Ole, 23.12.2026): Meta-Formular Pfotenschutz verweist in der Einwilligung hierher
  katze: { produkt: "Katzenkrankenversicherung", bezeichnung: "Katzenversicherung" },
  // Kindersparplan (Ole, 27.12.2026): Quiz-Funnel in Perspective verweist in der Einwilligung hierher
  kindersparplan: { produkt: "Kindersparplan", bezeichnung: "Kindersparplan" },
};

type Props = { params: Promise<{ produkt: string }> };

const datum = (d: Date) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);

export default async function PartnerlisteSeite({ params }: Props) {
  const eintrag = PARTNER_PRODUKTE[(await params).produkt.toLowerCase()];
  if (!eintrag) notFound();
  const { partner, stand } = await ladePartnerProdukt(eintrag.produkt);
  const email = funnelDatenschutzEmail();
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-6">
      <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-6 text-[15px] leading-relaxed" data-partnerliste>
        <h1 className="text-xl font-bold">Partnerliste</h1>
        <p className="mt-2 text-[color:var(--muted)]">
          An diese Versicherungsvermittler geben wir Ihre Angaben weiter, wenn Sie eine Anfrage zu {eintrag.bezeichnung} stellen. Sie bekommen genau einen
          Vermittler.
        </p>
        <p className="mt-1 text-sm text-[color:var(--muted)]">Stand: {datum(stand ?? new Date())}</p>
        {partner.length ? (
          <ul className="mt-5 space-y-3">
            {partner.map((p, i) => (
              <li key={i} className="rounded-[var(--radius-md)] border border-[color:var(--border)] p-4">
                <p className="font-semibold">{p.firma}</p>
                {p.name ? <p className="text-[color:var(--muted)]">Ansprechpartner: {p.name}</p> : null}
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
                  {p.ort ? (
                    <>
                      <dt className="text-[color:var(--muted)]">Sitz</dt>
                      <dd>{p.ort}</dd>
                    </>
                  ) : null}
                  {p.registerNummer ? (
                    <>
                      <dt className="text-[color:var(--muted)]">Registernr.</dt>
                      <dd>{p.registerNummer}</dd>
                    </>
                  ) : null}
                </dl>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-5 rounded-[var(--radius-md)] border border-[color:var(--border)] p-4">Gerade nehmen keine Vermittler neue Anfragen an.</p>
        )}
        <p className="mt-5 text-sm text-[color:var(--muted)]">
          Registernummer nach § 34d GewO, einsehbar unter{" "}
          <a href="https://www.vermittlerregister.info" target="_blank" rel="noopener" className="font-medium text-[color:var(--brand)] underline">
            vermittlerregister.info
          </a>
          . Ihre Anfrage bearbeitet die Ole Kannapinn UG (haftungsbeschränkt), Lorenzstraße 58, 12209 Berlin. Widerruf Ihrer Einwilligung jederzeit per E-Mail
          an{" "}
          <a href={`mailto:${email}`} className="break-all font-medium text-[color:var(--brand)] underline">
            {email}
          </a>
          .{" "}
          <a href="https://performancegrowth.de/datenschutz" className="font-medium text-[color:var(--brand)] underline">
            Datenschutz
          </a>
        </p>
      </div>
    </main>
  );
}
