"use client";

// Admin: Pipedrive-Token für den Kunden eintragen (Ole, 01.12.2026). Der Token wird nie angezeigt.
import { useActionState } from "react";
import { Button } from "@/components/ui";
import { pipedriveTokenAdminAction, type PipedriveAdminState } from "../../actions";

const input = "h-10 w-full min-w-0 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 text-sm outline-none focus:border-[color:var(--brand)]";

export function PipedriveTokenAdmin({ customerId, verbunden }: { customerId: string; verbunden: boolean }) {
  const [state, action, pending] = useActionState<PipedriveAdminState, FormData>(pipedriveTokenAdminAction, {});
  return (
    <form action={action} className="space-y-2" data-funktion="admin-pipedrive-token">
      <input type="hidden" name="customerId" value={customerId} />
      <label className="block text-sm font-medium" htmlFor="admin-pipedrive-token">
        {verbunden ? "Token ändern" : "API-Token des Kunden"}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="admin-pipedrive-token" name="token" type="password" autoComplete="off" required placeholder="Token einfügen" className={input} />
        <Button type="submit" variant="secondary" size="md" disabled={pending}>
          {pending ? "Prüft …" : "Verbinden"}
        </Button>
      </div>
      {state.error ? <p className="text-sm text-rose-700" role="alert">{state.error}</p> : null}
      {state.message ? <p className="text-sm text-emerald-700">{state.message}</p> : null}
    </form>
  );
}
