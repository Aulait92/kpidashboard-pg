// Verlorene ausblenden (Ole, 08.12.2026): ohne Parameter fehlen Verlorene in Liste und Zählern aller Ansichten,
// `verlorene=zeigen` blendet sie ein, `verlorene=nur` zeigt nur sie. Suche findet weiter alle. Mandanten und Berater
// bleiben getrennt, kombinierbar mit Produkt.
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/app/buyer/actions", () => ({ getStornogruendePerLead: async () => new Map() }));

import { prisma } from "@/lib/prisma";
import { BuyerLeadsBody } from "@/components/buyer-leads-body";
import { FilterChips, type FilterField } from "@/components/ui/filter-chips";
import { BuyerLeadsTable } from "@/components/buyer-leads-table";
import type { TeamCtx } from "@/lib/team";
import { cleanupCustomer, makeBuyer, makeCustomer, requireTestDb } from "./db";

const ids: string[] = [];
beforeAll(() => requireTestDb());
afterEach(async () => {
  for (const id of ids.splice(0)) await cleanupCustomer(id);
});

const range = { from: new Date(Date.now() - 30 * 86_400_000), to: new Date(Date.now() + 60_000) };

function finde(node: ReactNode, pred: (el: ReactElement) => boolean): ReactElement[] {
  const out: ReactElement[] = [];
  const walk = (n: ReactNode) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!isValidElement(n)) return;
    if (pred(n)) out.push(n);
    const p = n.props as { children?: ReactNode; empty?: ReactNode };
    walk(p.children);
    if (p.empty) walk(p.empty);
  };
  walk(node);
  return out;
}

async function liste(team: TeamCtx, params: Record<string, string | undefined> = {}) {
  const el = await BuyerLeadsBody({
    customerId: team.customerId,
    team,
    range,
    q: params.q ?? "",
    view: params.ansicht ?? "",
    phaseKey: params.phase ?? "",
    params,
    basePath: "/buyer/kontakte",
  });
  const chips = finde(el, (e) => e.type === FilterChips)[0].props as { fields: FilterField[] };
  const tabelle = finde(el, (e) => e.type === BuyerLeadsTable)[0].props as { leads: { name: string }[]; empty: ReactNode };
  const nav = finde(el, (e) => e.type === "nav")[0];
  const zaehler = Object.fromEntries(
    finde(nav, (e) => !!(e.props as { href?: string }).href).map((l) => {
      const [label, n] = (l.props as { children: ReactNode[] }).children;
      return [label as string, isValidElement(n) ? Number((n.props as { children: unknown }).children) : null];
    }),
  );
  const anzeigen = finde(tabelle.empty, (e) => !!(e.props as Record<string, unknown>)["data-verlorene-anzeigen"]);
  return {
    feld: chips.fields.find((f) => f.kind === "select" && f.key === "verlorene") as Extract<FilterField, { kind: "select" }> | undefined,
    namen: tabelle.leads.map((l) => l.name).sort(),
    zaehler,
    anzeigenHref: anzeigen[0] ? ((anzeigen[0].props as { href: string }).href) : null,
  };
}

async function lead(customerId: string, name: string, status: string | null, extra: Record<string, unknown> = {}) {
  return prisma.lead.create({ data: { customerId, name, status, ...extra } });
}

describe("Kontakte: Verlorene ausblenden", () => {
  it("Standard ohne Verlorene (Liste und Zähler), einblenden, nur Verlorene; Suche findet alle", async () => {
    const c = await makeCustomer();
    ids.push(c.id);
    await lead(c.id, "Offen", "Neuer Lead");
    await lead(c.id, "Ohne Status", null);
    await lead(c.id, "Termin", "Termin vereinbart", { reached: true });
    await lead(c.id, "Kein Interesse", "Kein Interesse", { reached: true, lostReason: "kein_interesse" });
    await lead(c.id, "Disqualifiziert", "Disqualifiziert", { lostReason: "falsche_daten" });
    await lead(c.id, "Alt Disqualified", "Disqualified");
    const team: TeamCtx = { customerId: c.id, userId: null, teamRole: "owner" };

    const standard = await liste(team, { ansicht: "alle" });
    expect(standard.namen).toEqual(["Offen", "Ohne Status", "Termin"]);
    expect(standard.zaehler["Alle"]).toBe(3);
    // Chip ist ohne Parameter schon aktiv („Ohne Verlorene“), × schreibt „zeigen“
    expect(standard.feld).toMatchObject({ standard: "aus", leer: "zeigen" });

    const alle = await liste(team, { ansicht: "alle", verlorene: "zeigen" });
    expect(alle.namen).toHaveLength(6);
    expect(alle.zaehler["Alle"]).toBe(6);

    const nur = await liste(team, { ansicht: "alle", verlorene: "nur" });
    expect(nur.namen).toEqual(["Alt Disqualified", "Disqualifiziert", "Kein Interesse"]);
    expect(nur.zaehler["Alle"]).toBe(3);
    expect(nur.zaehler["Neu"]).toBe(0);

    // Suche: ohne Parameter alle Treffer, Chip ohne Standard
    const suche = await liste(team, { q: "Interesse" });
    expect(suche.namen).toEqual(["Kein Interesse"]);
    expect(suche.feld?.standard).toBeUndefined();
    // … außer der Verkäufer blendet sie ausdrücklich aus
    expect((await liste(team, { q: "Interesse", verlorene: "aus" })).namen).toEqual([]);

    // Phase „Kein Interesse“ zeigt die Verlorenen dieser Phase
    expect((await liste(team, { ansicht: "alle", phase: "kein-interesse" })).namen).toEqual(["Kein Interesse"]);
  });

  it("Nur offene Kontakte (Ole, 19.12.2026): Abschlüsse auch ausgeblendet, Zähler passen, Suche und Phase Abschluss zeigen sie", async () => {
    const c = await makeCustomer();
    ids.push(c.id);
    await lead(c.id, "Offen", "Neuer Lead");
    await lead(c.id, "Kunde", "Abschluss", { reached: true, closedAt: new Date() });
    await lead(c.id, "Kunde Police", "Abschluss", { reached: true, closedAt: new Date(), followUpAt: new Date(Date.now() - 3_600_000) });
    await lead(c.id, "Verloren", "Kein Interesse", { reached: true });
    const team: TeamCtx = { customerId: c.id, userId: null, teamRole: "owner" };

    const standard = await liste(team, { ansicht: "alle" });
    // Kunde mit fälliger Wiedervorlage (Police) bleibt als Aufgabe sichtbar
    expect(standard.namen).toEqual(["Kunde Police", "Offen"]);
    expect(standard.zaehler["Alle"]).toBe(2);
    expect(standard.feld).toMatchObject({ standard: "aus", leer: "zeigen" });
    // alte Links: verlorene=zeigen zeigt alles
    const alle = await liste(team, { ansicht: "alle", verlorene: "zeigen" });
    expect(alle.namen).toHaveLength(4);
    expect(alle.zaehler["Alle"]).toBe(4);
    expect((await liste(team, { q: "Kunde" })).namen).toEqual(["Kunde", "Kunde Police"]);
    expect((await liste(team, { ansicht: "alle", phase: "abschluss" })).namen).toEqual(["Kunde", "Kunde Police"]);
  });

  it("nur Abschlüsse: Chip und Handlung „Alle anzeigen“ im leeren Zustand", async () => {
    const c = await makeCustomer();
    ids.push(c.id);
    await lead(c.id, "Kunde", "Abschluss", { reached: true, closedAt: new Date() });
    const team: TeamCtx = { customerId: c.id, userId: null, teamRole: "owner" };
    const leer = await liste(team, { ansicht: "alle" });
    expect(leer.namen).toEqual([]);
    expect(leer.feld).toBeDefined();
    expect(leer.anzeigenHref).toBe("/buyer/kontakte?ansicht=alle&verlorene=zeigen");
  });

  it("ohne verlorene Kontakte kein Chip (spart Platz auf dem Handy)", async () => {
    const c = await makeCustomer();
    ids.push(c.id);
    await lead(c.id, "Offen", "Neuer Lead");
    const team: TeamCtx = { customerId: c.id, userId: null, teamRole: "owner" };
    expect((await liste(team, { ansicht: "alle" })).feld).toBeUndefined();
  });

  it("verlorener Kontakt mit wartender Antwort im Chat bleibt sichtbar", async () => {
    const c = await makeCustomer();
    ids.push(c.id);
    const l = await lead(c.id, "Meldet sich wieder", "Kein Interesse", { reached: true });
    await prisma.conversation.create({ data: { customerId: c.id, contactPhone: "+491700000001", leadId: l.id, needsAttention: true } });
    await lead(c.id, "Still verloren", "Kein Interesse", { reached: true });
    const team: TeamCtx = { customerId: c.id, userId: null, teamRole: "owner" };
    expect((await liste(team, { ansicht: "alle" })).namen).toEqual(["Meldet sich wieder"]);
    expect((await liste(team)).namen).toEqual(["Meldet sich wieder"]);
  });

  it("leer nur wegen Verlorener: Handlung „Verlorene anzeigen“ mit allen übrigen Filtern", async () => {
    const c = await makeCustomer();
    ids.push(c.id);
    await lead(c.id, "Weg", "Kein Interesse", { reached: true, source: "Kfz-Versicherung" });
    await lead(c.id, "Auch weg", "Disqualifiziert", { source: "Privatschutz" });
    const team: TeamCtx = { customerId: c.id, userId: null, teamRole: "owner" };
    const leer = await liste(team, { ansicht: "alle", produkt: "Kfz-Versicherung" });
    expect(leer.namen).toEqual([]);
    expect(leer.anzeigenHref).toBe("/buyer/kontakte?ansicht=alle&produkt=Kfz-Versicherung&verlorene=zeigen");
    expect((await liste(team, { ansicht: "alle", produkt: "Kfz-Versicherung", verlorene: "zeigen" })).namen).toEqual(["Weg"]);
  });

  it("Mandanten und Berater getrennt", async () => {
    const c = await makeCustomer();
    const fremd = await makeCustomer();
    ids.push(c.id, fremd.id);
    const berater = await makeBuyer(c.id, "advisor");
    await lead(c.id, "Eigen offen", "Nicht erreicht", { assignedUserId: berater.id });
    await lead(c.id, "Eigen verloren", "Kein Interesse", { assignedUserId: berater.id, reached: true });
    await lead(c.id, "Kollege verloren", "Kein Interesse", { reached: true });
    await lead(fremd.id, "Fremd verloren", "Kein Interesse", { reached: true });
    const team: TeamCtx = { customerId: c.id, userId: berater.id, teamRole: "advisor" };
    expect((await liste(team, { ansicht: "alle" })).namen).toEqual(["Eigen offen"]);
    const nur = await liste(team, { ansicht: "alle", verlorene: "nur" });
    expect(nur.namen).toEqual(["Eigen verloren"]);
    expect(nur.zaehler["Alle"]).toBe(1);
    const inhaber: TeamCtx = { customerId: c.id, userId: null, teamRole: "owner" };
    expect((await liste(inhaber, { ansicht: "alle", verlorene: "nur" })).namen).toEqual(["Eigen verloren", "Kollege verloren"]);
  });
});
