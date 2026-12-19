// Feedback nach den ersten 7 Tagen (Smileys 1–5) mit Kommentar, letzte 12 Monate (Ole, 19.12.2026: „Feedback auf der
// Qualitätsseite anzeigen“; vorher nur in der Kundenakte sichtbar). Gegenstück zur Weiterempfehlung (nps-card.tsx).

import { Smile } from "lucide-react";
import { Card, CardHeader, EmptyState } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import { nowMs } from "@/lib/now";
import { formatDateTime } from "@/lib/format";

const SMILEY = ["", "sehr schlecht", "schlecht", "geht so", "gut", "sehr gut"];

/** Antworten nach 7 Tagen der letzten 12 Monate (ohne Test und intern), neueste zuerst. */
export async function startFeedback() {
  const since = new Date(nowMs() - 365 * 24 * 60 * 60 * 1000);
  return prisma.customerFeedback.findMany({
    where: { kind: "day7", answeredAt: { gte: since }, score: { not: null }, customer: { plan: { not: "internal" }, isTest: false } },
    orderBy: { answeredAt: "desc" },
    select: { id: true, score: true, comment: true, answeredAt: true, customer: { select: { id: true, name: true } } },
  });
}

export async function StartFeedbackCard() {
  const rows = await startFeedback();
  const schnitt = rows.length ? rows.reduce((a, x) => a + x.score!, 0) / rows.length : null;
  return (
    <Card className="mb-6" data-start-feedback>
      <CardHeader
        title="Nach den ersten 7 Tagen"
        icon={Smile}
        actions={
          <span className="text-xs text-[color:var(--muted)]">
            letzte 12 Monate · {rows.length} {rows.length === 1 ? "Antwort" : "Antworten"}
            {schnitt != null ? ` · Schnitt ${schnitt.toLocaleString("de-DE", { maximumFractionDigits: 1 })} von 5` : ""}
          </span>
        }
      />
      {!rows.length ? (
        <EmptyState icon={Smile} title="Noch keine Antworten" text="Kunden werden nach 7 Tagen gefragt, wie der Start mit der App war (1 bis 5)." />
      ) : (
        <ul className="divide-y divide-[color:var(--border)]">
          {rows.slice(0, 30).map((x) => (
            <li key={x.id} className="flex gap-3 px-5 py-2.5 text-sm">
              <b className={`w-10 shrink-0 tabular-nums ${x.score! >= 4 ? "text-emerald-700" : x.score! <= 2 ? "text-rose-700" : ""}`}>{x.score}/5</b>
              <div className="min-w-0 flex-1">
                <a href={`/admin/neu/kunden/${x.customer.id}`} className="font-medium hover:underline">
                  {x.customer.name}
                </a>
                <span className="text-[color:var(--muted)]">
                  {" "}
                  · {SMILEY[x.score!] ?? ""} · {formatDateTime(x.answeredAt!)}
                </span>
                {x.comment ? <p className="mt-0.5 text-[color:var(--muted)]">„{x.comment}“</p> : <p className="mt-0.5 text-xs text-[color:var(--muted)]">ohne Kommentar</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
