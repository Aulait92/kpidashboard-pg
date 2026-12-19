"use client";

// Lieferung in Pipedrive (Pay-per-Lead, Ole 01.12.2026): Token eingeben, verbunden sehen, testen. Der Token wird nie
// angezeigt. Seltenes (Token ändern, trennen) steht unter „Mehr“.

import { useActionState } from "react";
import { CheckCircle2, Workflow } from "lucide-react";
import { Badge, Button, Card, CardHeader } from "@/components/ui";
import { pipedriveTestenAction, pipedriveTrennenAction, pipedriveVerbindenAction, type PipedriveState } from "./pipedrive-actions";
import { ConfirmSubmitButton } from "@/components/ui/confirm";

const input = "h-11 w-full min-w-0 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 text-base sm:text-sm outline-none focus:border-[color:var(--brand)]";

function Meldung({ s }: { s: PipedriveState }) {
  if (s.error) return <p className="text-sm text-rose-700" role="alert">{s.error}</p>;
  if (s.message) return <p className="text-sm text-emerald-700">{s.message}</p>;
  return null;
}

function TokenForm({ label, disabled }: { label: string; disabled: boolean }) {
  const [state, action, pending] = useActionState<PipedriveState, FormData>(pipedriveVerbindenAction, {});
  return (
    <form action={action} className="space-y-2">
      <label className="block text-sm font-medium" htmlFor="pipedrive-token">
        API-Token aus Pipedrive
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="pipedrive-token" name="token" type="password" autoComplete="off" required placeholder="Token einfügen" className={input} disabled={disabled} />
        <Button type="submit" variant="secondary" size="md" disabled={pending || disabled}>
          {pending ? "Prüft …" : label}
        </Button>
      </div>
      <p className="text-xs text-[color:var(--muted)]">In Pipedrive unter Persönliche Einstellungen › API.</p>
      <Meldung s={state} />
    </form>
  );
}

export function PipedriveKarte(p: {
  verbunden: boolean;
  pipelineName: string | null;
  stufe: string;
  fehler: string | null;
  reklamationsstufe: boolean;
  disabled: boolean;
}) {
  const [test, testAction, testPending] = useActionState<PipedriveState, FormData>(pipedriveTestenAction, {});
  const [trenn, trennAction, trennPending] = useActionState<PipedriveState, FormData>(pipedriveTrennenAction, {});
  return (
    <Card>
      <CardHeader
        title="Lieferung in Ihr Pipedrive"
        icon={Workflow}
        actions={p.verbunden ? <Badge tone={p.fehler ? "warning" : "success"}>{p.fehler ? "Bitte prüfen" : "Verbunden"}</Badge> : null}
      />
      <div className="space-y-4 px-5 pb-5 pt-4 text-sm" data-pipedrive>
        {p.verbunden ? (
          <>
            <p className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Neue Leads kommen als Deal in <b>{p.pipelineName ?? "Ihre Pipeline"}</b>, Stufe <b>{p.stufe}</b>.
              </span>
            </p>
            {p.fehler ? <p className="rounded-[var(--radius-sm)] bg-amber-50 px-3 py-2 text-amber-900">{p.fehler}</p> : null}
            <p className="text-[color:var(--muted)]">
              {p.reklamationsstufe
                ? "Reklamieren: Deal in die Stufe „Reklamation“ schieben. Wir prüfen und liefern für jede anerkannte Reklamation kostenlos nach."
                : "Für Reklamationen legen Sie in der Pipeline bitte eine Stufe „Reklamation“ an."}
            </p>
            <form action={testAction} className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="secondary" size="md" disabled={testPending || p.disabled}>
                {testPending ? "Prüft …" : "Verbindung testen"}
              </Button>
              <Meldung s={test} />
            </form>
            <details className="text-sm">
              <summary className="min-h-10 cursor-pointer py-2 font-medium text-[color:var(--brand)]">Mehr</summary>
              <div className="space-y-4 pt-2">
                <TokenForm label="Token ändern" disabled={p.disabled} />
                <form action={trennAction} className="flex flex-wrap items-center gap-3">
                  <ConfirmSubmitButton
                    confirm={{ title: "Pipedrive trennen?", message: "Neue Leads kommen danach nicht mehr als Deal in Pipedrive an.", confirmLabel: "Trennen", tone: "danger" }}
                    disabled={trennPending || p.disabled}
                    className="min-h-10 text-sm font-medium text-rose-700 hover:underline"
                  >
                    Pipedrive trennen
                  </ConfirmSubmitButton>
                  <Meldung s={trenn} />
                </form>
              </div>
            </details>
          </>
        ) : (
          <>
            <p>Verbinden Sie Ihr Pipedrive, dann legen wir jeden Lead direkt als Deal bei Ihnen an.</p>
            <TokenForm label="Verbinden" disabled={p.disabled} />
          </>
        )}
      </div>
    </Card>
  );
}
